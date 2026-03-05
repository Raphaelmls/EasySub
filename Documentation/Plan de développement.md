# Plan de développement — Projet "Boîte tah les fous" (RAG)

> **Version :** 1.0  
> **Date :** 04 mars 2026  
> **Équipe :** Semaine thématique  
> **Technologie centrale :** RAG (Retrieval-Augmented Generation)

---

## Table des matières

1. [Vue d'ensemble du projet](#1-vue-densemble-du-projet)
2. [Objectifs et livrables](#2-objectifs-et-livrables)
3. [Architecture générale](#3-architecture-générale)
4. [Stack technique](#4-stack-technique)
5. [Phases de développement](#5-phases-de-développement)
   - [Phase 1 — Initialisation et environnement](#phase-1--initialisation-et-environnement)
   - [Phase 2 — Pipeline RAG (Backend)](#phase-2--pipeline-rag-backend)
   - [Phase 3 — Interface utilisateur (Frontend)](#phase-3--interface-utilisateur-frontend)
   - [Phase 4 — Intégration et tests](#phase-4--intégration-et-tests)
   - [Phase 5 — Déploiement et finalisation](#phase-5--déploiement-et-finalisation)
6. [Calendrier prévisionnel](#6-calendrier-prévisionnel)
7. [Risques et mesures d'atténuation](#7-risques-et-mesures-datténuation)
8. [Critères de succès](#8-critères-de-succès)

---

## 1. Vue d'ensemble du projet

Le projet **"Boîte tah les fous"** est un **chatbot intelligent basé sur l'architecture RAG** (Retrieval-Augmented Generation). Il permet aux utilisateurs d'interroger une base documentaire en langage naturel. Le système récupère les passages pertinents dans les documents indexés, puis les soumet à un LLM (Large Language Model) pour générer une réponse contextualisée et précise.

### Principe de fonctionnement (RAG)

```
[Utilisateur] → Question
      ↓
[Embedding] → Vectorisation de la question
      ↓
[Vector Store] → Recherche des passages similaires (top-k)
      ↓
[LLM] → Génération d'une réponse augmentée par le contexte récupéré
      ↓
[Utilisateur] ← Réponse
```

---

## 2. Objectifs et livrables

### Objectifs principaux

| # | Objectif | Priorité |
|---|----------|----------|
| 1 | Indexer une base documentaire dans un vector store | 🔴 Haute |
| 2 | Mettre en place un pipeline RAG fonctionnel en backend | 🔴 Haute |
| 3 | Développer une interface de chat utilisateur intuitive | 🔴 Haute |
| 4 | Connecter le frontend au backend via une API REST | 🔴 Haute |
| 5 | Calibrer le seuil de similarité pour des réponses pertinentes | 🟠 Moyenne |
| 6 | Gérer l'historique de conversation | 🟠 Moyenne |
| 7 | Déployer l'application (local ou cloud) | 🟡 Basse |

### Livrables attendus

- ✅ API backend fonctionnelle (FastAPI / Flask)
- ✅ Interface web de chat (React / HTML/JS)
- ✅ Vector store alimenté par les documents du projet
- ✅ Documentation technique et guide d'utilisation
- ✅ Tests unitaires et d'intégration

---

## 3. Architecture générale

```
┌─────────────────────────────────────────────────────────────┐
│                        FRONTEND                             │
│         Interface de chat (React / HTML + JS)               │
│             Envoi de requêtes HTTP → API                    │
└──────────────────────────┬──────────────────────────────────┘
                           │ REST API (JSON)
┌──────────────────────────▼──────────────────────────────────┐
│                         BACKEND                             │
│                      FastAPI / Flask                        │
│                                                             │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │  Embedding  │ →  │ Vector Store │ →  │  LLM (OpenAI  │  │
│  │   Module    │    │ (ChromaDB /  │    │  / Ollama /   │  │
│  │             │    │   FAISS)     │    │   HuggingFace)│  │
│  └─────────────┘    └──────────────┘    └───────────────┘  │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │             Document Ingestion Pipeline              │  │
│  │   PDF / TXT / MD → Chunking → Embedding → Indexing  │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Stack technique

| Composant | Technologie retenue | Alternatives |
|-----------|---------------------|--------------|
| **Backend** | Python + FastAPI | Flask, Django |
| **LLM** | OpenAI GPT-4o / Ollama (local) | Mistral, Llama 3 |
| **Embeddings** | `text-embedding-3-small` (OpenAI) | `all-MiniLM-L6-v2` (HuggingFace) |
| **Vector Store** | ChromaDB | FAISS, Pinecone, Weaviate |
| **Orchestration RAG** | LangChain | LlamaIndex |
| **Frontend** | React + Vite | HTML/JS vanilla, Next.js |
| **Communication** | REST API (JSON) | WebSocket (temps réel) |
| **Environnement** | Python 3.11+, Node.js 18+ | — |
| **Gestion des dépendances** | `pip` + `requirements.txt` / `npm` | Poetry, conda |

---

## 5. Phases de développement

---

### Phase 1 — Initialisation et environnement

**Durée estimée :** 0,5 jour  
**Objectif :** Mettre en place la structure du projet, les environnements et les outils.

#### Tâches

- [ ] Créer la structure de dossiers du projet :
  ```
  projet-rag/
  ├── backend/
  │   ├── app/
  │   │   ├── api/
  │   │   ├── core/
  │   │   ├── ingestion/
  │   │   └── retrieval/
  │   ├── data/          ← documents source
  │   ├── vectorstore/   ← base vectorielle persistée
  │   ├── requirements.txt
  │   └── main.py
  ├── frontend/
  │   ├── src/
  │   └── package.json
  └── Documentation/
  ```
- [ ] Créer et activer l'environnement virtuel Python (`venv`)
- [ ] Installer les dépendances backend (`langchain`, `chromadb`, `fastapi`, `openai`, `uvicorn`, etc.)
- [ ] Initialiser le projet frontend (`npm create vite@latest` ou HTML/JS)
- [ ] Configurer les variables d'environnement (`.env`) : clé API OpenAI, configuration ChromaDB
- [ ] Initialiser un dépôt Git et définir le `.gitignore`

---

### Phase 2 — Pipeline RAG (Backend)

**Durée estimée :** 1,5 jour  
**Objectif :** Implémenter l'ingestion des documents et la chaîne RAG complète.

#### 2.1 — Ingestion des documents

- [ ] Développer le script de chargement des documents (PDF, TXT, MD) avec `langchain.document_loaders`
- [ ] Implémenter le **chunking** (découpage en segments) :
  - Stratégie : `RecursiveCharacterTextSplitter`
  - `chunk_size` : 500–1000 tokens
  - `chunk_overlap` : 100–200 tokens
- [ ] Générer les **embeddings** pour chaque chunk
- [ ] Persister les vecteurs dans **ChromaDB**
- [ ] Ajouter un système de métadonnées (source, page, date)

#### 2.2 — Pipeline de retrieval

- [ ] Implémenter la recherche par similarité cosinus
- [ ] Calibrer le **seuil de similarité** (valeur initiale recommandée : `0.3–0.5`)
- [ ] Configurer le nombre de documents récupérés (`top-k = 3 à 5`)
- [ ] Ajouter un re-ranking optionnel des résultats

#### 2.3 — Génération augmentée (LLM)

- [ ] Créer le **prompt template** RAG :
  ```
  Tu es un assistant expert. Réponds à la question en te basant 
  UNIQUEMENT sur le contexte fourni. Si tu ne trouves pas la réponse 
  dans le contexte, dis-le clairement.
  
  Contexte : {context}
  
  Question : {question}
  
  Réponse :
  ```
- [ ] Intégrer le LLM (OpenAI ou Ollama) via LangChain
- [ ] Implémenter la chaîne RAG complète (`RetrievalQA` ou `ConversationalRetrievalChain`)
- [ ] Gérer l'historique de conversation (mémoire conversationnelle)

#### 2.4 — API REST

- [ ] Créer les endpoints FastAPI :
  - `POST /api/chat` — Envoyer une question, recevoir une réponse
  - `POST /api/ingest` — Déclencher l'ingestion de nouveaux documents
  - `GET /api/health` — Vérifier l'état du serveur
  - `DELETE /api/history` — Réinitialiser l'historique de conversation
- [ ] Implémenter la gestion des erreurs et des timeouts
- [ ] Configurer CORS pour permettre les requêtes depuis le frontend

---

### Phase 3 — Interface utilisateur (Frontend)

**Durée estimée :** 1 jour  
**Objectif :** Développer une interface de chat ergonomique et responsive.

#### Tâches

- [ ] Concevoir la maquette de l'interface (wireframe)
- [ ] Développer les composants principaux :
  - **Zone de chat** : affichage des messages (utilisateur / assistant)
  - **Barre de saisie** : champ texte + bouton d'envoi
  - **Indicateur de chargement** (streaming ou spinner)
  - **Affichage des sources** : passages utilisés pour la réponse
- [ ] Implémenter la communication avec l'API backend (`fetch` / `axios`)
- [ ] Gérer les états : chargement, erreur, réponse vide
- [ ] Rendre l'interface responsive (mobile et desktop)
- [ ] Ajouter des fonctionnalités UX :
  - Envoi avec la touche `Entrée`
  - Défilement automatique vers le dernier message
  - Bouton "Nouvelle conversation"

---

### Phase 4 — Intégration et tests

**Durée estimée :** 1 jour  
**Objectif :** Vérifier le bon fonctionnement de l'ensemble du système.

#### 4.1 — Tests backend

- [ ] Tester l'ingestion des documents (vérifier que les chunks sont correctement stockés)
- [ ] Tester le retrieval : s'assurer que les bons passages sont récupérés pour différentes requêtes
- [ ] Ajuster le **seuil de similarité** et le `top-k` en fonction des résultats
- [ ] Tester l'API avec des outils comme Postman ou le Swagger intégré FastAPI (`/docs`)
- [ ] Tester les cas limites :
  - Question hors-sujet (aucun document pertinent)
  - Question ambiguë
  - Documents dupliqués

#### 4.2 — Tests frontend

- [ ] Vérifier la communication frontend ↔ backend
- [ ] Tester l'affichage des messages et des sources
- [ ] Vérifier la gestion des erreurs côté UI

#### 4.3 — Tests d'intégration

- [ ] Simulation de scénarios utilisateurs réels de bout en bout
- [ ] Évaluer la qualité des réponses générées (pertinence, précision, cohérence)
- [ ] Mesurer les temps de réponse (objectif : < 5 secondes)

---

### Phase 5 — Déploiement et finalisation

**Durée estimée :** 0,5 jour  
**Objectif :** Rendre l'application accessible et finir la documentation.

#### Tâches

- [ ] Choisir la cible de déploiement :
  - **Local** : `uvicorn main:app` + `npm run dev`
  - **Cloud** : Railway, Render, Hugging Face Spaces, ou Docker
- [ ] Créer un `Dockerfile` et `docker-compose.yml` (optionnel)
- [ ] Définir les variables d'environnement de production
- [ ] Finaliser le fichier `README.md` avec :
  - Instructions d'installation
  - Guide d'utilisation
  - Exemples de questions
- [ ] Finaliser les fichiers de documentation (`Architecture.md`, `Guideline de développement.md`)
- [ ] Préparer une démo pour la présentation finale

---

## 6. Calendrier prévisionnel

> **Contexte :** Semaine thématique intensive (5 jours)

| Jour | Matin | Après-midi |
|------|-------|------------|
| **Lundi** | Phase 1 : Initialisation et environnement | Phase 2.1 : Ingestion des documents |
| **Mardi** | Phase 2.2 : Retrieval + calibrage du seuil | Phase 2.3 : LLM + prompt template |
| **Mercredi** | Phase 2.4 : API REST | Phase 3 : Frontend (structure et composants) |
| **Jeudi** | Phase 3 : Frontend (intégration API) + polish UI | Phase 4 : Tests et ajustements |
| **Vendredi** | Phase 5 : Déploiement et documentation | Présentation et démo finale |

---

## 7. Risques et mesures d'atténuation

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Coûts API OpenAI élevés | Moyenne | Moyen | Utiliser Ollama en local (`llama3`, `mistral`) |
| Réponses hors-sujet du LLM | Haute | Haute | Affiner le prompt, ajuster le seuil de similarité |
| Qualité d'embedding insuffisante | Moyenne | Haute | Tester plusieurs modèles d'embedding |
| Taille des chunks non adaptée | Haute | Moyen | Itérer sur `chunk_size` et `chunk_overlap` |
| Problème de CORS backend/frontend | Moyenne | Faible | Configurer `allow_origins` dans FastAPI |
| Latence de réponse trop élevée | Faible | Moyen | Limiter le `top-k`, utiliser le streaming |
| Manque de temps (semaine courte) | Moyenne | Haute | Prioriser le MVP, reporter les fonctionnalités secondaires |

---

## 8. Critères de succès

Le projet sera considéré comme réussi si les critères suivants sont atteints :

| Critère | Mesure | Cible |
|---------|--------|-------|
| **Fonctionnalité** | Le chatbot répond correctement à des questions basées sur les documents | ≥ 80% de réponses pertinentes |
| **Performance** | Temps de réponse moyen | < 5 secondes |
| **Robustesse** | Le système ne plante pas sur des questions hors-sujet | 100% des cas gérés |
| **UX** | L'interface est intuitive et utilisable sans formation | Validation par les pairs |
| **Qualité du code** | Code commenté, structuré et maintenable | Revue par l'équipe |
| **Documentation** | README complet, architecture documentée | Docs complètes et à jour |

---

## Annexes

### A. Commandes utiles

```bash
# Lancer le backend
cd backend
uvicorn main:app --reload --port 8000

# Lancer le frontend
cd frontend
npm run dev

# Réindexer les documents
python -m app.ingestion.ingest --source data/

# Voir les logs ChromaDB
python -c "import chromadb; client = chromadb.PersistentClient('./vectorstore'); print(client.list_collections())"
```

### B. Variables d'environnement (`.env`)

```env
OPENAI_API_KEY=sk-...
CHROMA_PERSIST_DIR=./vectorstore
EMBEDDING_MODEL=text-embedding-3-small
LLM_MODEL=gpt-4o-mini
TOP_K=5
SIMILARITY_THRESHOLD=0.35
CHUNK_SIZE=800
CHUNK_OVERLAP=150
```

### C. Ressources et références

- [LangChain Documentation](https://python.langchain.com/docs/)
- [ChromaDB Documentation](https://docs.trychroma.com/)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [OpenAI API Reference](https://platform.openai.com/docs/)
- [Ollama — LLMs en local](https://ollama.com/)

---

*Document maintenu par l'équipe de développement — Semaine thématique 2026*
