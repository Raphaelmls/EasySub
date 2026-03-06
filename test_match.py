import requests

data = {
    "company_name": "Test",
    "company_size": "TPE",
    "company_age": "+ de 3 ans",
    "company_region": "Île-de-France",
    "company_dept": "75",
    "company_naf": "47.11D",
    "company_sector": "Supermarchés",
    "project_title": "",
    "project_description": "",
    "project_domain": "",
    "project_budget": "",
    "role": "Dirigeant"
}

try:
    res = requests.post("http://localhost:8000/api/match", json=data)
    print("Status:", res.status_code)
    try:
        j = res.json()
        print("Answer length:", len(j.get('answer', '')))
        print("Answer preview:", j.get('answer', '')[:100])
    except:
        print("Text:", res.text)
except Exception as e:
    print(e)
