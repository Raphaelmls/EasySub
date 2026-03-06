"""
Configuration centrale — chargement des variables d'environnement.
"""
import os
from dotenv import load_dotenv  # type: ignore

load_dotenv()

# --- API Keys ---
OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")

LLM_MODEL: str = os.getenv("LLM_MODEL", "gpt-4o-mini")
EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")

# --- Paramètres RAG ---
TOP_K: int = int(os.getenv("TOP_K", "5"))
CHUNK_SIZE: int = int(os.getenv("CHUNK_SIZE", "800"))
CHUNK_OVERLAP: int = int(os.getenv("CHUNK_OVERLAP", "150"))

# --- Chemins de fichiers (Relatifs au dossier backend) ---
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR: str = os.getenv("DATA_DIR", os.path.join(BASE_DIR, "data"))
VECTORSTORE_DIR: str = os.getenv("VECTORSTORE_DIR", os.path.join(BASE_DIR, "vectorstore"))

# --- Supabase ---
SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY: str = os.getenv("SUPABASE_KEY", "")
SUPABASE_DB_URL: str = os.getenv("SUPABASE_DB_URL", "")
