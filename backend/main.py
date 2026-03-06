"""
Point d'entrée principal du backend — Projet RAG "EasySub"

Lancement :
    uvicorn main:app --reload --port 8000

Documentation interactive :
    http://localhost:8000/docs       ← Swagger UI
    http://localhost:8000/redoc      ← ReDoc
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router

# ── Application FastAPI ────────────────────────────────────────────────────────
app = FastAPI(
    title="🤖 EasySub — RAG API",
    description=(
        "API backend pour le chatbot RAG.\n\n"
        "**Workflow :**\n"
        "1. Dépose tes documents dans `backend/data/`\n"
        "2. Appelle `POST /api/ingest` pour indexer les documents\n"
        "3. Utilise `POST /api/chat` pour poser des questions\n"
    ),
    version="1.0.0",
    contact={
        "name": "Équipe EasySub",
    },
)

# ── CORS — Autoriser le frontend local ────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:8080",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "https://easy-sub.vercel.app",
        "https://easysub.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Inclusion des routes ───────────────────────────────────────────────────────
app.include_router(router)


# ── Route racine ──────────────────────────────────────────────────────────────
@app.get("/", tags=["Accueil"])
async def root():
    return {
        "message": "🤖 EasySub — RAG API opérationnelle !",
        "docs": "http://localhost:8000/docs",
        "health": "http://localhost:8000/api/health",
    }


# ── Démarrage direct (optionnel) ──────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
