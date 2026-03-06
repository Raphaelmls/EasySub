from app.retrieval.rag_chain import rag_chain
import json
import asyncio

async def diag():
    # Profil TPE typique en Nouvelle-Aquitaine (75) / Gironde (33)
    profile = {
        "company_name": "Diagnostic Corp",
        "company_size": "TPE",
        "company_age": "+ de 3 ans",
        "company_region": "75", 
        "company_dept": "33",
        "company_naf": "47.11D",
        "role": "Dirigeant d'entreprise",
        "project_title": "", # Exploratoire
        "project_description": "",
        "project_domain": "",
        "project_budget": ""
    }
    
    output = []
    output.append("--- DIAGNOSTIC RECHERCHE EXPLORATOIRE ---")
    output.append(json.dumps(profile, indent=2))
    
    try:
        result = rag_chain.match(profile)
        output.append("\n--- RÉSULTAT OBTENU ---")
        output.append(f"Nombre de documents trouvés via RAG: {len(result.get('sources', []))}")
        output.append(f"Réponse IA:\n{result.get('answer', '')}")
    except Exception as e:
        output.append(f"\n💥 ERREUR : {e}")

    with open('full_diag_fixed.txt', 'w', encoding='utf-8') as f:
        f.write("\n".join(output))

if __name__ == "__main__":
    asyncio.run(diag())
