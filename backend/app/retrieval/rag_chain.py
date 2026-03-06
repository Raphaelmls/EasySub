"""
Chaîne RAG (Retrieval-Augmented Generation).

Gère :
  - Le chargement de l'index FAISS
  - La recherche de passages similaires
  - La génération de réponses via LLM avec historique de conversation
"""
from typing import Any, Optional

from langchain_openai import OpenAIEmbeddings, ChatOpenAI  # type: ignore
from langchain_core.documents import Document  # type: ignore
from langchain_core.prompts import PromptTemplate, ChatPromptTemplate  # type: ignore
from langchain_classic.chains.combine_documents import create_stuff_documents_chain  # type: ignore
from supabase.client import create_client  # type: ignore
from pydantic import SecretStr  # type: ignore

from app.core.config import (  # type: ignore
    OPENAI_API_KEY,
    LLM_MODEL,
    EMBEDDING_MODEL,
    TOP_K,
    VECTORSTORE_DIR,
    SUPABASE_URL,
    SUPABASE_KEY,
)


# ── Prompt personnalisé ────────────────────────────────────────────────────────
RAG_PROMPT_TEMPLATE = """Tu es un assistant expert et bienveillant du projet "EasySub".
Réponds à la question de l'utilisateur en te basant UNIQUEMENT sur le contexte fourni ci-dessous.

Règles importantes :
- Si la réponse se trouve dans le contexte, réponds de manière claire et précise.
- Si tu ne trouves pas la réponse dans le contexte, dis-le honnêtement sans inventer.
- Réponds toujours en français.
- Cite les sources quand c'est pertinent.

Contexte extrait des documents :
{context}

Question : {question}

Réponse :"""

RAG_PROMPT = PromptTemplate(
    template=RAG_PROMPT_TEMPLATE,
    input_variables=["context", "question"],
)


class RAGChain:
    """Encapsule la chaîne RAG complète."""

    def __init__(self):
        self._chain: Optional[Any] = None
        self._vectorstore: Optional[Any] = None
        # Historique de conversation (liste de tuples (question, réponse))
        self._chat_history: list[tuple[str, str]] = []

    def _get_embeddings_client(self):
        return OpenAIEmbeddings(
            model=EMBEDDING_MODEL,
            api_key=SecretStr(OPENAI_API_KEY),
        )

    def _get_llm(self):
        return ChatOpenAI(
            model=LLM_MODEL,
            api_key=SecretStr(OPENAI_API_KEY),
            temperature=0.2,
        )

    def _get_relevant_documents(self, query: str, k: int = 5, filters: Optional[dict] = None, threshold: float = 0.2) -> list:
        """Recherche manuelle avec filtres Hard SQL (Architecture Industrielle)."""
        embeddings = self._get_embeddings_client()
        query_vector = embeddings.embed_query(query)
        
        if filters is None:
            filters = {}

        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
        
        # Préparation des paramètres pour la fonction SQL match_documents
        rpc_params = {
            "query_embedding": query_vector,
            "match_threshold": threshold,
            "match_count": k,
            # Nouveaux Hard Filters
            "filter_region": filters.get("region"),
            "filter_dept": filters.get("dept"),
            "filter_beneficiary": filters.get("beneficiary"),
            "filter_naf": filters.get("naf"),
            "filter_budget": filters.get("budget"),
            "filter_size": filters.get("size")
        }

        print(f"DEBUG - RPC Params: { {k: v for k, v in rpc_params.items() if k != 'query_embedding'} }")

        res = supabase.rpc("match_documents", rpc_params).execute()

        docs = []
        for row in res.data:
            docs.append(Document(
                page_content=row["content"],
                metadata=row["metadata"]
            ))
        return docs

    def match(self, profile: dict) -> dict:
        """
        Architecture "Hard Filters + Scoring IA".
        """
        print(f"DEBUG - Incoming Profile: {profile}")

        # ── 1. Extraction des filtres Hard & Contextuels ───────────────────────
        company_name   = profile.get("company_name", "Inconnue")
        company_size   = profile.get("company_size", "")
        company_age    = profile.get("company_age", "")
        company_region = profile.get("company_region", "") # Code INSEE attendu (ex: 75)
        company_dept   = profile.get("company_dept", "")   # Code Dept attendu (ex: 33)
        company_naf    = profile.get("company_naf", "")    # Code NAF (ex: 47.11D)
        company_sector = profile.get("company_sector", "")
        
        project_title  = profile.get("project_title", "")
        project_desc   = profile.get("project_description", "")
        project_domain = profile.get("project_domain", "")
        project_budget = profile.get("project_budget")

        # Conversion du budget en nombre si c'est une string
        try:
            if project_budget: 
                project_budget = float(str(project_budget).replace(" ", "").replace("€", ""))
        except:
            project_budget = None

        # ── 2. Requête vectorielle purement sémantique ──────────────────────────
        is_global_search = not project_title.strip() or not project_desc.strip()
        
        if is_global_search:
            # Recherche ultra-large pour ne rien rater
            vector_query = f"Liste des aides et subventions disponibles pour une entreprise"
            search_k = 100 
        else:
            vector_query = f"Projet {project_domain} : {project_title}. {project_desc}"
            search_k = 10

        # ── 3. Normalisation des filtres pour SQL ─────────────────────────────
        def norm(v):
            if v is None: return None
            s = str(v).strip()
            return s if s != "" else None

        # Mapping du rôle vers le type de bénéficiaire SQL
        user_role = profile.get("role", "Entreprise")
        beneficiary_filter = "Entreprise"
        if "Association" in user_role:
            beneficiary_filter = "Association"
        elif "Porteur" in user_role or "Individu" in user_role:
            beneficiary_filter = "Individu" 
        elif "Collectivité" in user_role:
            beneficiary_filter = "Collectivité"

        sql_filters = {
            "region": norm(company_region),
            "dept": norm(company_dept),
            "beneficiary": beneficiary_filter,
            "naf": None if is_global_search else norm(company_naf), # On ignore le NAF en recherche ouverte
            "budget": None if is_global_search else project_budget,
            "size": norm(company_size)
        }

        print(f"DEBUG - Final SQL Filters: {sql_filters} (is_global={is_global_search})")

        # On récupère les aides éligibles (SQL) classées par pertinence (Vecteurs)
        docs = self._get_relevant_documents(
            vector_query, 
            k=search_k, 
            filters=sql_filters,
            threshold=-1.0 if is_global_search else 0.2
        )

        
        print(f"DEBUG - Found {len(docs)} matching documents.")


        filtered_docs = docs



        # ── 4. Prompt LLM avec contraintes géographiques et thématiques ─────────
        geo_constraint = (
            f"La région de l'entreprise est '{company_region}'. "
            f"Propose EN PRIORITÉ des aides locales (aide territoriale) de cette région "
            f"ou des aides nationales accessibles partout en France. "
            f"EXCLUS impérativement les aides territoriales d'autres régions françaises."
            if company_region else
            "Propose des aides nationales ou régionales pertinentes."
        )

        coherence_constraint = (
            f"Le projet porte sur : '{project_title}' dans le domaine {project_domain}. "
            f"Description : {project_desc[:300]}. "
            f"Propose UNIQUEMENT des aides directement liées à ce type de projet. "
            f"N'inclus PAS d'aides dont le thème est sans rapport (ex: numérique si le projet "
            f"est thermique/énergétique, emploi si le projet est immobilier, etc.)."
        )

        size_constraint = (
            f"L'entreprise a {company_size} salarié(s) et existe depuis {company_age}. "
            f"Ne propose que les aides pour lesquelles ces critères sont éligibles."
        )


        budget_line = f"- Budget : {project_budget}€\n" if project_budget else ""

        if is_global_search:
            system_prompt = (
                "Tu es un expert en aides publiques. Ta tâche est de lister TOUTES les aides fournies dans le contexte ci-dessous.\n"
                "IMPORTANT : Ne commence PAS ta réponse par des phrases comme 'Aucune aide ne correspond' ou 'Voici les aides'. Commence DIRECTEMENT par le titre de la première aide (## [Nom]).\n"
                "Les documents fournis ont DÉJÀ été filtrés par le système comme étant éligibles. Tu n'as PAS à re-vérifier les critères. Tu DOIS extraire les informations de CHAQUE bloc du contexte.\n\n"
                "Pour CHAQUE bloc du contexte, utilise ce format strict :\n"
                "## [Nom exact de l'aide]\n"
                "**Description :** [Résumé court]\n"
                "**Montant :** [Montant ou fourchette]\n"
                "**Difficulté :** [1-5]/5\n"
                "**Lien officiel :** [URL de l'aide]\n"
                "**Catégorie :** [Catégorie]\n\n"
                "Context:\n{context}"
            )
        else:
            system_prompt = (
                "Tu es un moteur de matching d'aides et subventions français, expert et rigoureux.\n\n"
                f"PROFIL ENTREPRISE :\n"
                f"- Nom : {company_name}\n"
                f"- Taille : {company_size}\n"
                f"- Ancienneté : {company_age}\n"
                f"- Secteur : {company_sector}\n"
                f"- Région : {company_region}\n\n"
                f"PROJET :\n- Titre : {project_title}\n- Domaine : {project_domain}\n{budget_line}- Description : {project_desc[:400]}\n\n"
                f"CONTRAINTES ABSOLUES (à respecter impérativement) :\n"
                f"1. GÉOGRAPHIE : {geo_constraint}\n"
                f"2. COHÉRENCE : {coherence_constraint}\n"
                f"3. ÉLIGIBILITÉ : {size_constraint}\n\n"
                "Si aucune aide du catalogue ne correspond vraiment à ces critères, "
                "dis-le clairement plutôt que de proposer des aides non pertinentes.\n\n"
                "Pour CHAQUE aide retenue, structure ta réponse EXACTEMENT ainsi :\n\n"
                "## [Nom exact de l'aide]\n"
                "**Pourquoi ça correspond :** [2-3 phrases justifiant la pertinence]\n"
                "**Montant estimé :** [montant max ou fourchette en euros]\n"
                "**Difficulté dossier :** [1-5]/5\n"
                "**Lien officiel :** [URL de l'aide trouvée dans les sources si disponible]\n"
                "**Catégorie :** [Innovation / Écologie / Emploi / Export / Autre]\n\n"
                "Réponds uniquement depuis le contexte fourni.\n\n"
                "Context:\n{context}"
            )

        prompt = ChatPromptTemplate.from_messages([
            ("system", system_prompt),
            ("human", "{input}"),
        ])

        llm = self._get_llm()
        chain = create_stuff_documents_chain(llm, prompt)

        if is_global_search:
            user_input = "Liste-moi sans exception absolument toutes les aides qui te sont fournies dans le contexte."
        else:
            user_input = (

                f"Identifie les 3 à 5 meilleures aides pour ce projet de {project_domain} "
                f"({project_title}) pour une entreprise de {company_size} salarié(s) "
                f"localisée en {company_region}."
            )

        response = chain.invoke({"input": user_input, "context": filtered_docs})
        sources = list(set([d.metadata.get("id", "Fiche") for d in filtered_docs]))

        return {"answer": response, "sources": sources}


    def ask(self, question: str) -> dict:
        """Pose une question libre au chatbot RAG."""
        docs = self._get_relevant_documents(question, k=TOP_K)

        llm = self._get_llm()

        system_prompt = (
            "Tu es un assistant expert et bienveillant du projet 'EasySub'. "
            "Réponds à la question en te basant UNIQUEMENT sur le contexte fourni. "
            "Si tu ne sais pas, dis-le. "
            "\n\nContext:\n{context}"
        )

        prompt = ChatPromptTemplate.from_messages([
            ("system", system_prompt),
            ("human", "{input}"),
        ])

        chain = create_stuff_documents_chain(llm, prompt)
        response = chain.invoke({"input": question, "context": docs})
        sources = list(set([d.metadata.get("source_file", "Document") for d in docs]))

        return {"answer": response, "sources": sources}

    def reset_memory(self):
        """Réinitialise l'historique de conversation."""
        self._chat_history = []

    def is_ready(self) -> bool:
        """Vérifie si la configuration Supabase est présente."""
        return bool(SUPABASE_URL and SUPABASE_KEY)


# ── Instance globale (singleton) ──────────────────────────────────────────────
rag_chain = RAGChain()
