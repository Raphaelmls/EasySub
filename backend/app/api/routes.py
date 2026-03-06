"""
Routes de l'API REST FastAPI.

Endpoints :
  GET  /api/health    → État du serveur
  POST /api/chat      → Envoyer une question au chatbot RAG
  POST /api/ingest    → Déclencher l'ingestion des documents
  DELETE /api/history → Réinitialiser l'historique de conversation
"""
from fastapi import APIRouter, HTTPException, BackgroundTasks  # type: ignore
from pydantic import BaseModel, Field  # type: ignore
import threading

from app.retrieval.rag_chain import rag_chain  # type: ignore
from app.ingestion.ingest import run_ingestion  # type: ignore
from app.core.config import DATA_DIR, VECTORSTORE_DIR  # type: ignore
import httpx  # type: ignore

router = APIRouter(prefix="/api")

# ── Verrou pour éviter les ingestions simultanées ─────────────────────────────
_ingestion_lock = threading.Lock()
_ingestion_running = False


# ── Schémas Pydantic ──────────────────────────────────────────────────────────
class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000, description="Question de l'utilisateur")


class ChatResponse(BaseModel):
    answer: str
    sources: list[str]


class MatchRequest(BaseModel):
    company_name:   str = ""
    company_size:   str = ""
    company_age:    str = ""
    company_region: str = ""
    company_dept:   str = ""
    company_naf:    str = ""
    company_sector: str = ""
    project_title:  str = ""
    project_description: str = ""
    project_domain: str = ""
    project_budget: str = ""
    role:           str = ""



class StatusResponse(BaseModel):
    status: str
    message: str
    vectorstore_ready: bool


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.get("/health", response_model=StatusResponse, tags=["Système"])
async def health_check():
    """Vérifie l'état du serveur et du vector store."""
    is_ready = rag_chain.is_ready()
    return StatusResponse.model_construct(
        status="ok",
        message="Serveur en ligne" + (" — Vector store chargé ✅" if is_ready else " — Vector store non initialisé ⚠️"),
        vectorstore_ready=is_ready,
    )


@router.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest):
    """
    Pose une question au chatbot RAG.
    
    Le chatbot recherche les passages pertinents dans les documents indexés
    et génère une réponse contextualisée.
    """
    if not rag_chain.is_ready():
        raise HTTPException(
            status_code=503,
            detail="Le vector store n'est pas initialisé. Lance d'abord l'ingestion des documents via POST /api/ingest",
        )

    try:
        result = rag_chain.ask(request.question)
        return ChatResponse.model_construct(
            answer=result["answer"],
            sources=result["sources"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la génération : {str(e)}")


@router.post("/match", response_model=ChatResponse, tags=["Matching"])
async def match_subsidies(request: MatchRequest):
    """
    Moteur de matching intelligent d'aides/subventions.
    
    Reçoit un profil structuré (entreprise + projet) et retourne les aides
    les plus pertinentes, filtrées par région, taille, âge et thématique.
    """
    if not rag_chain.is_ready():
        raise HTTPException(
            status_code=503,
            detail="Le vector store n'est pas initialisé.",
        )

    try:
        result = rag_chain.match(request.model_dump())
        return ChatResponse.model_construct(
            answer=result["answer"],
            sources=result["sources"],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors du matching : {str(e)}")


@router.post("/ingest", tags=["Documents"])
async def ingest_documents(background_tasks: BackgroundTasks):
    """
    Lance l'ingestion des documents du dossier data/ en arrière-plan.
    
    Place tes fichiers (PDF, TXT, MD, DOCX) dans le dossier backend/data/
    puis appelle cet endpoint.
    """
    global _ingestion_running

    if _ingestion_running:
        raise HTTPException(
            status_code=409,
            detail="Une ingestion est déjà en cours. Attends qu'elle se termine.",
        )

    def _run():
        global _ingestion_running
        _ingestion_running = True
        try:
            run_ingestion(source_dir=DATA_DIR, persist_dir=VECTORSTORE_DIR)
            # Recharger la chaîne RAG après ingestion
            rag_chain._chain = None
        finally:
            _ingestion_running = False

    background_tasks.add_task(_run)

    return {
        "status": "started",
        "message": f"Ingestion lancée en arrière-plan depuis le dossier '{DATA_DIR}'",
    }


@router.delete("/history", tags=["Chat"])
async def reset_history():
    """Réinitialise l'historique de conversation du chatbot."""
    rag_chain.reset_memory()
    return {"status": "ok", "message": "Historique de conversation réinitialisé ✅"}
