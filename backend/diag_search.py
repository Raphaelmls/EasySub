from app.retrieval.rag_chain import rag_chain
import json
import asyncio

def diag():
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
    
    print("\n--- DIAGNOSTIC RECHERCHE EXPLORATOIRE ---")
    print(f"Profiling: {json.dumps(profile, indent=2)}")
    
    try:
        # On lance le match
        result = rag_chain.match(profile)
        
        print("\n--- RÉSULTAT OBTENU ---")
        print(f"Nombre de documents trouvés via RAG: {len(result.get('sources', []))}")
        print(f"Réponse IA (premiers 500 caract.):\n{result.get('answer', '')[:500]}...")
        
        if "aucune aide" in result.get('answer', '').lower() or "ne correspond pas" in result.get('answer', '').lower():
            print("\n❌ L'IA a répondu qu'elle n'avait rien trouvé.")
        else:
            print("\n✅ L'IA a trouvé des résultats.")
            
    except Exception as e:
        print(f"\n💥 ERREUR CRITIQUE : {e}")

if __name__ == "__main__":
    diag()
