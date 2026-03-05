import os
import sys
from dotenv import load_dotenv
from typing import Optional
from langchain_openai import OpenAIEmbeddings, ChatOpenAI
from langchain_community.vectorstores import SupabaseVectorStore
from supabase.client import create_client
from langchain.chains import ConversationalRetrievalChain
from langchain_core.prompts import PromptTemplate
from pydantic import SecretStr

# Ajouter le chemin racine
sys.path.append(os.getcwd())
load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

RAG_PROMPT_TEMPLATE = """Tu es un assistant expert. Réponds via le contexte :
{context}
Question : {question}
Réponse :"""

RAG_PROMPT = PromptTemplate(
    template=RAG_PROMPT_TEMPLATE,
    input_variables=["context", "question"],
)

def debug_rag():
    print("1. Connecting to Supabase...")
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    
    print("2. Initializing Embeddings...")
    embeddings = OpenAIEmbeddings(
        model="text-embedding-3-small",
        api_key=SecretStr(OPENAI_API_KEY),
    )
    
    print("3. Connecting to VectorStore...")
    vectorstore = SupabaseVectorStore(
        client=supabase,
        embedding=embeddings,
        table_name="documents",
        query_name="match_documents",
    )
    
    print("4. Testing direct RPC call...")
    try:
        res = supabase.rpc("match_documents", {
            "query_embedding": [0.1] * 1536,
            "match_threshold": 0.5,
            "match_count": 1
        }).execute()
        print("   ✅ RPC direct Success!")
    except Exception as e:
        print(f"   ❌ RPC direct ERROR: {e}")

    print("5. Testing similarity search via LangChain...")
    try:
        docs = vectorstore.similarity_search("Test", k=1)
        print(f"   ✅ Found {len(docs)} documents.")
    except Exception as e:
        print(f"   ❌ Similarity search ERROR: {e}")
        return

    print("6. building chain...")
    llm = ChatOpenAI(
        model="gpt-4o-mini",
        api_key=SecretStr(OPENAI_API_KEY),
        temperature=0.3,
    )
    
    chain = ConversationalRetrievalChain.from_llm(
        llm=llm,
        retriever=vectorstore.as_retriever(search_kwargs={"k": 1}),
        combine_docs_chain_kwargs={"prompt": RAG_PROMPT},
    )
    
    print("6. Invoking chain...")
    try:
        result = chain.invoke({"question": "Quelles aides ?", "chat_history": []})
        print(f"Success! Answer length: {len(result['answer'])}")
    except Exception as e:
        print(f"Invoke ERROR: {e}")

if __name__ == "__main__":
    debug_rag()
