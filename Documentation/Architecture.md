# Architectureprojetraph.md
> **Projet** : Application d’éligibilité + accompagnement aux subventions/financements (V1 Région Nouvelle-Aquitaine)  
> **Stack cible** : Frontend **Next.js** · Backend **Python (FastAPI)** · **Supabase (Postgres + pgvector)** · LLM/Embeddings **OpenAI**  
> **Environnement dev** : “Antigravity” = IDE agentique (n’impacte pas l’architecture runtime). :contentReference[oaicite:0]{index=0}

---

## 1) Objectif produit (V1)
### 1.1 Ce que fait la V1
- Onboarding via **SIRET** → récupération automatique des infos entreprise via API type **Pappers**.
- Questionnaire projet (catégories) → première shortlist d’aides pertinentes.
- Mode “avancé” type **chatbot** → reformulation/optimisation du projet + suggestions d’aides supplémentaires.
- Accès aux résultats **après création de compte**.
- Suivi de dossiers + génération / pré-remplissage de documents (progressif).

### 1.2 Périmètre data V1
- Base d’aides/subventions **limitée Nouvelle-Aquitaine** (Région + acteurs pertinents locaux).
- Conception extensible (V2) : État, ADEME, Europe, etc.

---

## 2) Vue d’ensemble (C4 – niveau “Containers”)

### 2.1 Containers
1. **Web App (Next.js)**
   - UI onboarding SIRET
   - UI questionnaire projet
   - UI résultats (liste + fiches aides)
   - UI “dossier” (statut, pièces, deadlines)
   - UI chat avancé (streaming)

2. **API Backend (FastAPI)**
   - AuthZ (validation JWT Supabase)
   - Services métier (Entreprise, Projet, Matching, Chat, Dossier, Docs)
   - Orchestration embeddings / RAG
   - Webhooks / jobs

3. **Supabase**
   - **Postgres** (données structurées)
   - **pgvector** (recherche sémantique)
   - **Auth** (users, sessions)
   - **Storage** (pièces, exports)

4. **Worker (Python)**
   - Tâches longues : ingestion data aides, parsing docs, embeddings, génération documents, indexation

5. **Provider externe**
   - API **Pappers** (ou équivalent) pour données entreprise via SIRET
   - OpenAI (embeddings + LLM)

---

## 3) Flux principaux

### 3.1 Onboarding SIRET
1. Front envoie SIRET → Backend `/company/lookup`
2. Backend appelle Pappers → normalise les champs
3. Backend upsert dans `companies` + `company_profiles`
4. Front affiche vérification + création de compte (Supabase Auth)
5. Association `user_id` ↔ `company_id`

### 3.2 Questionnaire projet (mode guidé)
1. Front → `/project/create` avec catégories + infos clés
2. Backend stocke `projects` + `project_answers`
3. Backend lance `matching_run` (synchrone ou job) :
   - filtres règles (secteur, taille, localisation, maturité)
   - ranking sémantique (vector search)
4. Résultats → `project_matches` + retour UI

### 3.3 Chat avancé (mode “conseil”)
1. Front (chat) → `/chat/stream`
2. Backend récupère contexte :
   - entreprise (profil)
   - projet (réponses + texte libre)
   - top aides candidates (RAG)
3. Backend construit prompt + streaming réponse
4. Le chat peut proposer :
   - ajustements formulation projet
   - documents à préparer
   - aides alternatives
   - actions “ajouter au dossier”

### 3.4 Suivi de dossiers
- L’utilisateur “épingle” une aide → `dossiers`
- Upload pièces (Supabase Storage) + checklist
- Génération de documents pré-remplis (DOCX/PDF) via Worker

---

## 4) Modèle de données (Postgres)

### 4.1 Tables cœur
- `users` (géré par Supabase Auth)
- `companies` (siret, raison_sociale, naf, effectif, CA, localisation, etc.)
- `company_profiles` (infos enrichies, JSON normalisé)
- `projects` (titre, description, statut, dates)
- `project_answers` (réponses questionnaire, JSON ou lignes normalisées)
- `aids` (programme, organisme, type, montant, échéances, url, etc.)
- `aid_eligibility_rules` (règles structurées : taille, secteur, zone, etc.)
- `aid_documents` (pièces demandées, gabarits)
- `aid_chunks` (chunks texte source)
- `aid_embeddings` (vector, metadata, chunk_id)
- `matching_runs` (date, version algo, paramètres)
- `project_matches` (project_id, aid_id, score, explications)
- `dossiers` (user_id, project_id, aid_id, statut)
- `dossier_files` (storage path, type, date)
- `chat_threads`, `chat_messages` (optionnel : historisation)

### 4.2 Extensions & index
- Extension `vector` (pgvector)
- Index ANN (selon pgvector) sur `aid_embeddings(vector)`
- Index btree sur `companies.siret`, `aids.region`, `aids.deadline`, etc.

---

## 5) Moteur “Matching” (règles + sémantique)

### 5.1 Pipeline de scoring
1. **Pré-filtrage déterministe** (hard filters)
   - Région / zone éligible
   - Type d’entité (PME, asso, collectivité…)
   - Taille (effectifs, CA)
   - Secteur NAF / thématique projet

2. **Récupération sémantique (vector search)**
   - embedding du projet + embedding des chunks aides
   - top-K chunks → agrégation par `aid_id`

3. **Rank final**
   - Score = w1*rules + w2*semantic + w3*deadline + w4*difficulté_accessibilité (si modélisée)
   - Génération d’explications : “pourquoi éligible” + “quoi fournir”

### 5.2 Versioning
- `matching_runs.algorithm_version`
- Paramètres stockés en JSON pour audit / reproductibilité

---

## 6) Sécurité & conformité
- Auth : **Supabase Auth** (JWT côté client)
- Backend valide le JWT (clé JWKS Supabase) + applique les permissions
- RLS (Row Level Security) sur tables sensibles (`projects`, `dossiers`, etc.)
- Secrets en `.env` (jamais dans le repo)
- Rate limiting sur endpoints (anti-abus)
- Journalisation (sans PII inutile)

---

## 7) Observabilité
- Logs structurés (JSON)
- Traces (OpenTelemetry optionnel)
- Métriques (latence, taux erreur, coût tokens/embeddings)
- Table `llm_usage` optionnelle (project_id, tokens, coût estimé)

---

## 8) Déploiement local (Docker Compose recommandé)
- `web` : Next.js
- `api` : FastAPI
- `worker` : tasks
- `redis` : queue (si Celery/RQ)
- `supabase` : soit Supabase cloud, soit Supabase local (CLI)

---

## 9) Dépendances & librairies (liste recommandée)

> Les versions exactes sont à pinner au moment d’init (npm/pip lock). Ci-dessous : choix robustes “standard industrie”.

### 9.1 Frontend (Next.js + UI)
- **next**, **react**, **react-dom**
- **typescript**, **@types/node**, **@types/react**
- **tailwindcss**, **postcss**, **autoprefixer**
- **shadcn/ui** (génère des composants), **lucide-react**
- **@supabase/supabase-js** (Auth + DB + Storage)
- **@tanstack/react-query** (cache/fetching)
- **axios** *ou* fetch natif (choisir 1)
- **zod** (validation schémas)
- **react-hook-form** + **@hookform/resolvers**
- Chat UI :
  - **react-markdown** + **remark-gfm** (rendu réponses)
  - **eventsource-parser** (si streaming SSE)
- Qualité :
  - **eslint**, **eslint-config-next**
  - **prettier** + **prettier-plugin-tailwindcss**

**Optionnels**
- **zustand** (state léger)
- **date-fns** (dates)
- **posthog-js** (analytics) ou rien en V1

---

### 9.2 Backend API (Python / FastAPI)
- **fastapi**
- **uvicorn[standard]**
- **pydantic** + **pydantic-settings**
- HTTP :
  - **httpx** (appels Pappers, etc.)
  - **tenacity** (retries/backoff)
- DB :
  - **sqlalchemy>=2**
  - **asyncpg** (driver Postgres async)
  - **alembic** (migrations)
- Supabase :
  - **supabase** (client python) *ou* accès direct Postgres via SQLAlchemy (souvent préférable)
- Sécurité :
  - **python-jose[cryptography]** (JWT) *ou* **pyjwt**
  - **passlib[bcrypt]** (si besoin de hashing hors Supabase Auth)
  - **slowapi** (rate limiting)
- Parsing / ingestion :
  - **pypdf** (PDF simple)
  - **python-docx** (DOCX)
  - **beautifulsoup4** + **lxml** (HTML)
  - **unstructured** (optionnel, parsing plus “intelligent”)
- LLM / RAG :
  - **openai** (SDK officiel)
  - **tiktoken** (compter tokens)
  - **langchain** *ou* **llama-index** (choisir 1 framework RAG)
- Fichiers / templates :
  - **docxtpl** (pré-remplissage DOCX)
  - **reportlab** (PDF) *ou* **weasyprint** (HTML→PDF)
- Logging :
  - **structlog** *ou* **loguru** (choisir 1)

**Tests**
- **pytest**
- **pytest-asyncio**
- **httpx** (client test)
- **respx** (mock httpx) ou **responses**
- **factory-boy** (fixtures)

---

### 9.3 Worker / Jobs (Python)
Choisir **1** stratégie :
- **Celery** + **redis** (classique)
  - deps : **celery**, **redis**
- **RQ** + Redis (plus simple)
  - deps : **rq**, **redis**
- **Dramatiq** + Redis (robuste)
  - deps : **dramatiq[redis]**

Planification (optionnel) :
- **apscheduler** (cron applicatif)

---

### 9.4 Data / Vector (Postgres)
- Activer **pgvector**
- Supabase : policies RLS, Storage buckets, extensions

---

### 9.5 Tooling / DevOps
- **docker**, **docker-compose**
- **pre-commit**
- **ruff** (lint/format) ou **black+isort** (choisir 1 approche)
- **mypy** (typage)
- **dotenv** : **python-dotenv** (si pas via pydantic-settings)

---

## 10) Arborescence repo (proposée)

/apps
/web # Next.js
/api # FastAPI
/worker # tâches async
/packages
/shared # types, schémas Zod, utils
/infra
docker-compose.yml
supabase/ # config si supabase local
/docs
Architectureprojetraph.md


---

## 11) Variables d’environnement (exemples)
### 11.1 Front
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 11.2 Backend/Worker
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server only)
- `DATABASE_URL` (Postgres)
- `PAPPERS_API_KEY` (ou équivalent)
- `OPENAI_API_KEY`
- `OPENAI_MODEL_CHAT`
- `OPENAI_MODEL_EMBEDDINGS`
- `REDIS_URL` (si queue)
- `APP_ENV=local|prod`

---

## 12) Choix techniques à figer (recommandation)
- RAG framework : **LlamaIndex** (simple) *ou* **LangChain** (plus écosystème) → choisir 1.
- Queue : **RQ** (simple V1) *ou* **Celery** (si tu prévois beaucoup de jobs).
- PDF : **pypdf** (V1) puis **unstructured** si tu as des PDF “sales”.
- Génération docs : **docxtpl** (pré-remplissage fiable) + export PDF via **weasyprint** si tu veux un rendu propre.

---

## 13) Definition of Done (architecture)
- Tous les flux 3.1 → 3.4 fonctionnels en local
- Matching versionné + explicable (stocké en DB)
- RLS actif (aucun user ne voit les projets d’un autre)
- Logs + tests endpoints critiques
- Aucune clé/secrets dans le repo