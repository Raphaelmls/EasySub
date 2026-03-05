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
RAG_PROMPT_TEMPLATE = """Tu es un assistant expert et bienveillant du projet "Boite tah les fous".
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

    def _get_relevant_documents(self, query: str, k: int = 5) -> list:
        """Recherche manuelle pour éviter le bug LangChain-Supabase."""
        embeddings = OpenAIEmbeddings(
            model=EMBEDDING_MODEL,
            api_key=SecretStr(OPENAI_API_KEY),
        )
        query_vector = embeddings.embed_query(query)
        
        supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
        # Appel RPC direct (robuste aux versions de supabase-py)
        res = supabase.rpc("match_documents", {
            "query_embedding": query_vector,
            "match_threshold": 0.1,  # Seuil bas pour être sûr de trouver
            "match_count": k,
        }).execute()
        
        docs = []
        for row in res.data:
            docs.append(Document(
                page_content=row["content"],
                metadata=row["metadata"]
            ))
        return docs

    def ask(self, question: str) -> dict:
        """
        Pose une question au chatbot RAG avec recherche manuelle.
        """
        # Obtenir les documents
        docs = self._get_relevant_documents(question, k=TOP_K)
        
        # Préparer le contexte
        context = "\n\n".join([d.page_content for d in docs])
        
        # Générer avec le LLM
        llm = ChatOpenAI(
            model=LLM_MODEL,
            api_key=SecretStr(OPENAI_API_KEY),
            temperature=0.3,
        )
        
        # Chaîne de génération avec les documents récupérés
        system_prompt = (
            "Tu es un assistant expert et bienveillant du projet 'Boite tah les fous'. "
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
        
        # Extraire les sources
        sources = list(set([d.metadata.get("source_file", "Document") for d in docs]))
        
        return {
            "answer": response,
            "sources": sources,
        }

    def reset_memory(self):
        """Réinitialise l'historique de conversation."""
        self._chat_history = []

    def is_ready(self) -> bool:
        """Vérifie si la configuration Supabase est présente."""
        return bool(SUPABASE_URL and SUPABASE_KEY)


# ── Instance globale (singleton) ──────────────────────────────────────────────
rag_chain = RAGChain()
