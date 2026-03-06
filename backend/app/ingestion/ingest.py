"""
Pipeline d'ingestion des documents.

Usage :
    python -m app.ingestion.ingest
    python -m app.ingestion.ingest --source ./data

Ce script :
  1. Charge tous les fichiers du dossier data/ (PDF, TXT, MD, DOCX)
  2. Découpe les documents en chunks
  3. Génère les embeddings via OpenAI
  4. Stocke les vecteurs dans un index FAISS persistant
"""
import os
import argparse
import traceback
from pathlib import Path

from langchain_community.document_loaders import (  # type: ignore
    PyPDFLoader,
    TextLoader,
    Docx2txtLoader,
)
from langchain_core.documents import Document  # type: ignore
from langchain_text_splitters import RecursiveCharacterTextSplitter  # type: ignore
from langchain_openai import OpenAIEmbeddings  # type: ignore
from langchain_community.vectorstores import SupabaseVectorStore  # type: ignore
from supabase.client import create_client  # type: ignore
from pydantic import SecretStr  # type: ignore

from app.core.config import (  # type: ignore
    OPENAI_API_KEY,
    EMBEDDING_MODEL,
    CHUNK_SIZE,
    CHUNK_OVERLAP,
    DATA_DIR,
    VECTORSTORE_DIR,
    SUPABASE_URL,
    SUPABASE_KEY,
)


LOADERS = {
    ".pdf":  PyPDFLoader,
    ".txt":  TextLoader,
    ".md":   TextLoader,
    ".docx": Docx2txtLoader,
    ".json": TextLoader,
}


import json

def load_documents(source_dir: str) -> list:
    """Charge les documents, avec un traitement spécial pour bdd2.json."""
    data_to_ingest = []
    source_path = Path(source_dir)
    bdd2_path = source_path / "bdd2.json"

    if bdd2_path.exists():
        print(f"📦 Traitement de la base structurée : {bdd2_path.name}")
        try:
            with open(bdd2_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                aides = data.get("aides", [])
                for aide in aides:
                    hard = aide.get("hard", {})
                    filt = aide.get("filter", {})
                    
                    vector_text = (
                        f"Titre : {filt.get('title')}\n"
                        f"Description : {filt.get('description_short')}\n"
                        f"Éligibilité : {filt.get('eligibility_text')}\n"
                        f"Mots-clés : {', '.join(filt.get('keywords', []))}"
                    )
                    
                    metadata = {
                        "id": aide.get("id"),
                        "url": filt.get("url"),
                        "amount_text": filt.get("amount_text_raw"),
                        "authority": aide.get("source", {}).get("authority"),
                        "aid_form": hard.get("aid_form"),
                        "domain_primary": hard.get("domain_primary")
                    }
                    
                    # On garde la chaîne brute (ex: "TPE/PME/ETI") pour le filtrage SQL flexible
                    normalized_size = hard.get("company_size", "")


                    # On stocke tout dans un dictionnaire simple pour l'ingestion
                    entry = {
                        "content": vector_text,
                        "metadata": metadata,
                        "sql_columns": {
                            "region_codes": hard.get("coverage", {}).get("insee_region_codes", []),
                            "dept_codes": hard.get("coverage", {}).get("departement_codes", []),
                            "beneficiaries": hard.get("beneficiaries", []),
                            "naf_included": hard.get("naf", {}).get("included_prefixes", []),
                            "naf_excluded": hard.get("naf", {}).get("excluded_prefixes", []),
                            "company_size": normalized_size,
                            "budget_min": hard.get("financial", {}).get("project_budget_min_eur"),
                            "aid_type": hard.get("aid_type_clear")
                        }
                    }

                    data_to_ingest.append(entry)
            print(f"   ✅ {len(aides)} aides chargées de bdd2.json")
        except Exception as e:
            print(f"   ❌ Erreur lors de la lecture de bdd2.json : {e}")

    return data_to_ingest


def build_vectorstore(data_entries: list, persist_dir: str):
    """Génère les embeddings et stocke dans les colonnes spécifiques de Supabase."""
    print(f"\n🔢 Génération des embeddings et envoi vers Supabase (Architecture Hard-Filters)...")

    if not SUPABASE_URL or not SUPABASE_KEY:
        print("❌ Erreur: SUPABASE_URL ou SUPABASE_KEY manquante.")
        return

    embeddings = OpenAIEmbeddings(
        model=EMBEDDING_MODEL,
        api_key=SecretStr(OPENAI_API_KEY),
    )

    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    
    print("🧹 Nettoyage de la base existante...")
    supabase.table("documents").delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()

    print(f"🚀 Envoi de {len(data_entries)} aides vers Supabase...")
    
    for entry in data_entries:
        # 1. Générer le vecteur
        vec = embeddings.embed_query(entry["content"])
        
        # 2. Préparer l'insertion
        sql = entry["sql_columns"]
        payload = {
            "content": entry["content"],
            "metadata": entry["metadata"],
            "embedding": vec,
            "region_codes": sql.get("region_codes"),
            "dept_codes": sql.get("dept_codes"),
            "beneficiaries": sql.get("beneficiaries"),
            "naf_included": sql.get("naf_included"),
            "naf_excluded": sql.get("naf_excluded"),
            "company_size": sql.get("company_size"),
            "budget_min": sql.get("budget_min"),
            "aid_type": sql.get("aid_type")
        }
        
        try:
            supabase.table("documents").insert(payload).execute()
        except Exception as e:
            print(f"   ❌ Erreur sur aide '{entry['metadata'].get('id')}': {e}")
            # Accès sécurisé aux attributs d'erreur Supabase/Postgrest s'ils existent
            msg = getattr(e, 'message', None)
            det = getattr(e, 'details', None)
            hnt = getattr(e, 'hint', None)
            if msg: print(f"      Message: {msg}")
            if det: print(f"      Details: {det}")
            if hnt: print(f"      Hint: {hnt}")


    print(f"✅ Ingestion terminée. La base est prête pour le matching industriel !")




def run_ingestion(source_dir: str = DATA_DIR, persist_dir: str = VECTORSTORE_DIR):
    """Point d'entrée principal du pipeline d'ingestion."""
    print("=" * 55)
    print("  🚀 Pipeline d'ingestion RAG — Démarrage")
    print("=" * 55)

    # 1. Charger
    docs = load_documents(source_dir)
    if not docs:
        return

    # 3. Vectoriser et persister
    build_vectorstore(docs, persist_dir)

    print("\n" + "=" * 55)
    print("  ✅ Ingestion terminée avec succès !")
    print("=" * 55)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Pipeline d'ingestion RAG")
    parser.add_argument("--source", default=DATA_DIR, help="Dossier source des documents")
    parser.add_argument("--output", default=VECTORSTORE_DIR, help="Dossier de persistance FAISS")
    args = parser.parse_args()

    run_ingestion(source_dir=args.source, persist_dir=args.output)
