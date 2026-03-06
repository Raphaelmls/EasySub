import sys
from app.core.supabase_client import get_supabase
import json

supabase = get_supabase()
response = supabase.table("documents").select("metadata").limit(10).execute()
print(f"Found {len(response.data)} docs.")
for row in response.data:
    print(json.dumps(row['metadata'], indent=2, ensure_ascii=False))

