import os
import sys
from dotenv import load_dotenv

# Ajouter le chemin racine
sys.path.append(os.getcwd())
load_dotenv()

from app.retrieval.rag_chain import rag_chain

def test_ask():
    print("Testing rag_chain.ask...")
    try:
        # On s'assure que le vector store est initialisé
        if not rag_chain.is_ready():
            print("❌ RAG Chain not ready (Missing Config)")
            return
        
        result = rag_chain.ask("Quelles sont les aides pour une TPE ?")
        print("✅ SUCCESS!")
        print("Answer:", result["answer"])
        print("Sources:", result["sources"])
    except Exception as e:
        print(f"❌ ERROR: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    test_ask()
