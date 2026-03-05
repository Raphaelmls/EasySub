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


def load_documents(source_dir: str) -> list:
    """Charge tous les documents supportés depuis source_dir."""
    documents = []
    source_path = Path(source_dir)

    if not source_path.exists():
        print(f"⚠️  Le dossier {source_dir} n'existe pas. Création...")
        source_path.mkdir(parents=True, exist_ok=True)
        print(f"📁 Dossier créé : {source_dir}")
        print("   → Dépose tes fichiers (PDF, TXT, MD, DOCX, JSON) dans ce dossier puis relance l'ingestion.")
        return []

    found_files = list(source_path.rglob("*"))
    supported = [f for f in found_files if f.suffix.lower() in LOADERS and f.is_file()]

    if not supported:
        print(f"⚠️  Aucun fichier supporté trouvé dans {source_dir}")
        print(f"   Extensions acceptées : {', '.join(LOADERS.keys())}")
        return []

    print(f"📂 {len(supported)} fichier(s) trouvé(s) dans {source_dir}")

    for file_path in supported:
        loader_class = LOADERS[file_path.suffix.lower()]
        try:
            if file_path.suffix.lower() in [".txt", ".json", ".md"]:
                loader = loader_class(str(file_path), encoding="utf-8", autodetect_encoding=True)
            else:
                loader = loader_class(str(file_path))
            docs = loader.load()
            # Ajouter métadonnées
            for doc in docs:
                doc.metadata["source_file"] = file_path.name
                doc.metadata["file_path"] = str(file_path)
            documents.extend(docs)
            print(f"   ✅ {file_path.name} ({len(docs)} page(s)/section(s))")
        except Exception as e:
            print(f"   ❌ Erreur sur {file_path.name} : {e}")

    return documents


def split_documents(documents: list) -> list:
    """Découpe les documents en chunks."""
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP,
        length_function=len,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_documents(documents)
    print(f"\n✂️  Découpage : {len(documents)} doc(s) → {len(chunks)} chunk(s)")
    print(f"   (chunk_size={CHUNK_SIZE}, chunk_overlap={CHUNK_OVERLAP})")
    return chunks


def build_vectorstore(chunks: list, persist_dir: str):
    """Génère les embeddings et stocke dans Supabase."""
    print(f"\n🔢 Génération des embeddings ({EMBEDDING_MODEL}) et envoi vers Supabase ({SUPABASE_URL})...")

    if not SUPABASE_URL or not SUPABASE_KEY:
        print("❌ Erreur: SUPABASE_URL ou SUPABASE_KEY manquante.")
        return

    embeddings = OpenAIEmbeddings(
        model=EMBEDDING_MODEL,
        api_key=SecretStr(OPENAI_API_KEY),
    )

    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    
    print(f"🚀 Envoi de {len(chunks)} morceaux de texte vers la table 'documents'...")
    
    try:
        vectorstore = SupabaseVectorStore.from_documents(
            chunks,
            embeddings,
            client=supabase,
            table_name="documents",
            query_name="match_documents",
            chunk_size=100, # Envoyer par paquets plus petits pour éviter les timeouts
        )
        print(f"✅ Documents stockés avec succès dans Supabase !")
        return vectorstore
    except Exception as e:
        print(f"❌ Erreur lors de l'envoi à Supabase : {e}")
        traceback.print_exc()
        if "match_documents" in str(e):
            print("\n💡 ASTUCE: L'erreur indique probablement que vous n'avez pas encore créé la fonction 'match_documents' dans SQL Editor sur Supabase.")
        raise e


def run_ingestion(source_dir: str = DATA_DIR, persist_dir: str = VECTORSTORE_DIR):
    """Point d'entrée principal du pipeline d'ingestion."""
    print("=" * 55)
    print("  🚀 Pipeline d'ingestion RAG — Démarrage")
    print("=" * 55)

    # 1. Charger
    docs = load_documents(source_dir)
    if not docs:
        return

    # 2. Découper
    chunks = split_documents(docs)
    if not chunks:
        print("❌ Aucun chunk généré. Vérifier les documents.")
        return

    # 3. Vectoriser et persister
    build_vectorstore(chunks, persist_dir)

    print("\n" + "=" * 55)
    print("  ✅ Ingestion terminée avec succès !")
    print("=" * 55)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Pipeline d'ingestion RAG")
    parser.add_argument("--source", default=DATA_DIR, help="Dossier source des documents")
    parser.add_argument("--output", default=VECTORSTORE_DIR, help="Dossier de persistance FAISS")
    args = parser.parse_args()

    run_ingestion(source_dir=args.source, persist_dir=args.output)
