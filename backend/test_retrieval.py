import sys
from app.retrieval.rag_chain import rag_chain

print("Ready:", rag_chain.is_ready())

sql_filters = {
    "region": "Île-de-France",
    "dept": "75",
    "beneficiary": "Entreprise",
    "naf": None,
    "budget": None,
    "size": "TPE"
}

docs = rag_chain._get_relevant_documents("Liste des aides et subventions disponibles pour une entreprise", k=100, filters=sql_filters, threshold=0.0)
print("Docs found:", len(docs))
for d in docs[:3]:
    print(" -", d.metadata.get('name', 'ID: '+str(d.metadata.get('id'))))
