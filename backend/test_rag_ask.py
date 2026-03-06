import os
import sys
from dotenv import load_dotenv

# Ajouter le chemin racine au sys.path pour les imports app.
sys.path.append(os.getcwd())

load_dotenv()

from app.retrieval.rag_chain import rag_chain

try:
    print("Testing rag_chain.ask('Test query')...")
    # Une question simple pour voir si la connexion et la recherche fonctionnent
    result = rag_chain.ask("Quelles aides existent ?")
    print("Success!")
    print(f"Answer: {result['answer']}")
    print(f"Sources: {result['sources']}")
except Exception as e:
    print(f"Error during RAG ask: {e}")
    import traceback
    traceback.print_exc()
