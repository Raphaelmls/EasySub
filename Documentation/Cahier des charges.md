# Cahier_des_charges_V1 — Application de qualification & matching d’aides/subventions
**Version :** 1.0 (V1 / MVP)  
**Contexte :** Développement sur Antigravity, exécution & hébergement **en local** (poste serveur).  
**Stack cible :** Frontend **Next.js**, Backend **Python**, DB **Supabase (Postgres + pgvector)**, LLM/Embeddings **OpenAI**.  
**Périmètre données aides :** **Région Nouvelle-Aquitaine uniquement** en V1 (extensible France/État/ADEME/Europe en V2+).

---

## 1) Objectif produit
Créer une application qui permet à une entreprise :
1. d’entrer son **SIRET** et obtenir une **fiche entreprise** enrichie automatiquement (API type Pappers),
2. de décrire son projet via un **questionnaire** ou un **mode avancé (chatbot)**,
3. d’obtenir une liste **classée** des **aides/subventions/financements** potentiellement accessibles, avec estimation de gains, difficulté et étapes,
4. de consulter les résultats **uniquement après création de compte**,
5. de préparer la **phase 2** : suivi de dossiers, pièces, génération/pré-remplissage de documents.

---

## 2) Périmètre V1 (MVP)
### Inclus (MUST)
- Onboarding **SIRET** + enrichissement entreprise (via backend).
- Questionnaire projet (mode simple).
- Mode avancé (chat) pour clarifier le projet et produire un profil structuré.
- Moteur de matching (métadonnées + recherche vectorielle).
- Page résultats verrouillée (gating) → création de compte requise.
- Page résultats complète (liste condensée) + pages détail aide.
- Stockage des données (entreprise/projet/matching) sur Supabase.
- Traçabilité minimale (sources, versioning des aides, logs).

### Hors périmètre V1 (prévu V2+)
- Suivi de dossier complet (kanban, jalons, relances automatiques).
- Génération/pré-remplissage automatique de documents (Cerfa / annexes) **en production**.
- Paiement / abonnement.
- Connexion multi-utilisateurs côté entreprise (admin/membres).
- Extension nationale (État/ADEME/Europe) et agrégation multi-régions.

---

## 3) Personas & cas d’usage
### Personas principaux
- **Dirigeant TPE/PME** : peu de temps, veut un diagnostic rapide et actionnable.
- **Responsable administratif/financier** : veut checklist, pièces, délais, complexité.
- **Chargé de projet** : veut optimiser le cadrage du projet pour maximiser l’éligibilité.

### Cas d’usage V1 (User Stories)
- En tant qu’utilisateur, je saisis un SIRET et je récupère automatiquement les infos de mon entreprise.
- En tant qu’utilisateur, je décris mon projet via cases + texte court, et j’obtiens un aperçu des aides pertinentes.
- En tant qu’utilisateur, je parle à un chatbot qui me pose des questions et reformule mon projet “financeur”.
- En tant qu’utilisateur, je vois un aperçu des résultats mais je dois créer un compte pour voir le détail.
- En tant qu’utilisateur connecté, je consulte une liste d’aides classées avec montants estimés, difficulté, et j’ouvre une fiche détaillée.

---

## 4) Parcours utilisateur (UX) — V1
### 4.1 Parcours “Simple” (Questionnaire)
1. Landing → CTA “Trouver mes aides”
2. Écran SIRET → validation + lookup
3. Écran “Fiche entreprise” (pré-remplie) → confirmer / corriger champs manquants
4. Écran “Projet — questionnaire” :
   - catégories (cases)
   - questions structurantes (budget, calendrier, localisation, maturité)
   - description courte
5. Écran “Aperçu résultats” (verrouillé) :
   - “X aides détectées — jusqu’à Y€ estimés”
   - CTA “Créer un compte pour voir le détail”
6. Signup/Login (Supabase Auth)
7. Écran “Résultats complets” + filtres
8. Écran “Détail d’une aide”

### 4.2 Parcours “Avancé” (Chatbot)
Étapes 1–3 identiques, puis :
4. Chat (style messagerie) : l’IA pose des questions, clarifie, reformule.
5. Sortie : résumé structuré + hypothèses + infos manquantes + recommandations.
6–8 identiques au parcours simple.

---

## 5) Exigences fonctionnelles détaillées

### 5.1 Module Entreprise (SIRET)
**MUST**
- Validation du SIRET (format 14 chiffres).
- Appel **backend** à l’API externe (jamais depuis le frontend).
- Stockage d’un **snapshot** daté des données entreprise (audit / reproductibilité).
- Gestion erreurs : SIRET invalide, non trouvé, quota, timeouts.

**SHOULD**
- Fallback (API alternative) si la principale est indisponible.
- Cache (ex : 24h) pour limiter coûts & latence.

**Données à récupérer (cible)**
- Raison sociale, forme juridique, adresse, code postal, commune, région
- Code NAF/APE, effectif (tranche), date création
- Statut (active/inactive), dirigeants (si dispo)
- Indicateurs utiles : PME/ETI (approx via effectif), secteur, localisation.

---

### 5.2 Module Projet (Questionnaire)
**MUST**
- Catégories (multi-sélection) : ex. énergie / rénovation / mobilité / numérique / industrie / RH / export / innovation / culture / environnement / etc.
- Questions structurantes (minimum) :
  - budget (min/max ou tranche)
  - calendrier (date de début / durée)
  - localisation du projet (commune/département/région)
  - maturité (idée / étude / prototype / déploiement)
- Champ “Description courte” (500–1500 caractères recommandé).
- Génération d’un **Project Profile** structuré (JSON) côté backend.

**SHOULD**
- Suggestions de catégories basées sur la description.
- Détection d’informations manquantes.

---

### 5.3 Module Chat “Avancé”
**MUST**
- UI conversation (bubbles, typing indicator, historique).
- L’IA doit :
  - poser des questions ciblées,
  - reformuler le projet “financeur”,
  - produire/mettre à jour un **Project Profile JSON** en continu,
  - signaler clairement les hypothèses et informations manquantes.
- Bouton “Terminer” → génère un résumé structuré final.

**Contraintes**
- Pas d’invention de règles : si incertain → “à vérifier” + raison.
- Conversations rattachées à un `project_id` et un `matching_run_id`.

---

### 5.4 Moteur de Matching Aides/Subventions
**MUST**
- Filtrage par **métadonnées** (hard filters) :
  - région (Nouvelle-Aquitaine en V1)
  - type de bénéficiaire (entreprise / association / collectivité)
  - secteur / NAF (si applicable)
  - taille (effectif / CA si dispo)
  - thématiques / catégories
  - dates / fenêtres de dépôt
- Scoring & classement des aides.
- Explication “pourquoi” (reasons) + “bloquants” (blockers).
- Estimation des gains :
  - si règle connue : min/max (plafonds, taux, assiette)
  - sinon : indiquer “non calculable automatiquement” + pourquoi.

**SHOULD**
- Recherche hybride :
  1) SQL filtres,
  2) recherche vectorielle (pgvector) sur le texte normalisé,
  3) rerank simple (pondération métadonnées + similarité).

**Sortie attendue (par aide)**
- score (0–100)
- gain estimé min/max (ou inconnu)
- difficulté (1–5) + justification
- deadlines / périodicité
- temps dossier estimé
- pièces principales (liste)
- critères d’éligibilité résumés
- liens & source (trace)

---

### 5.5 Résultats & Détail d’une aide
**MUST**
- Avant création de compte : aperçu limité (nombre d’aides + range gain global).
- Après login :
  - Liste condensée (cards) avec : nom aide, gain estimé, difficulté, deadline, temps dossier.
  - Filtres : catégorie, difficulté, montant, deadline, type financeur.
  - Page détail : critères, étapes, pièces, contacts/liens, conseils.

**SHOULD**
- “Comparer” 2–3 aides (vue simple).
- “À faire ensuite” : checklist actionnable.

---

### 5.6 Authentification & gating (Supabase Auth)
**MUST**
- Signup/Login via Supabase.
- Gating strict :
  - non connecté → pas d’accès à `matching_results` détaillés
  - connecté → accès uniquement à ses données (RLS).
- Rattacher une session pré-login :
  - un `matching_run_id` créé avant login doit être rattaché au user après signup.

---

## 6) IA / RAG — Spécifications

### 6.1 Rôle du LLM
- Transformer entrées utilisateur en **profil structuré** (Project Profile JSON).
- Générer des recommandations de cadrage (mode avancé).
- Produire des synthèses et checklists à partir des informations **sourcées** (RAG).

### 6.2 RAG (pgvector Supabase)
**Principe**
- Chaque aide est stockée avec :
  - texte normalisé,
  - métadonnées structurées,
  - embedding.
- Requête RAG :
  1) appliquer filtres (région, bénéficiaire, statut, dates),
  2) similarity search sur texte,
  3) sélectionner top-k,
  4) injecter au LLM avec consigne “répondre uniquement depuis le contexte”.

### 6.3 Garde-fous
- Toujours afficher : “éligibilité indicative, validation finale par le financeur”.
- Interdire l’invention de chiffres/règles : si absent du contexte → “inconnu / à vérifier”.
- Logger : `subsidy_version_id` utilisés dans les réponses (audit).

---

## 7) Modèle de données (Supabase) — V1

### 7.1 Tables
**organizations**
- id (uuid), siret, siren, name, naf, legal_form, address, city, region, headcount_range, created_at

**organization_snapshots**
- id, org_id, source, payload_json, fetched_at

**projects**
- id, org_id, title, description, categories (text[]), location_json, budget_min, budget_max, start_date, maturity_level, profile_json, created_at, created_by

**subsidies**
- id, name, authority, region, beneficiary_types (text[]), themes (text[]), status, created_at

**subsidy_versions**
- id, subsidy_id, version, raw_text, normalized_text, metadata_json, embedding (vector), updated_at

**matching_runs**
- id, org_id, project_id, created_at, parameters_json, model_versions_json

**matching_results**
- id, run_id, subsidy_id, score, estimated_gain_min, estimated_gain_max, difficulty, reasons_json, blockers_json

*(préparation V2)*
- `dossiers`, `dossier_tasks`, `document_templates`, `generated_documents`, `third_party_requirements`

### 7.2 Sécurité (RLS)
**MUST**
- RLS activée sur toutes les tables contenant des données client.
- Lecture/écriture limitée au propriétaire (`auth.uid()`).
- `subsidies`/`subsidy_versions` : lecture publique possible, écriture admin only.

---

## 8) API Backend (Python) — Endpoints V1

### 8.1 Endpoints (proposition)
- `POST /company/lookup`  
  **input:** `{ siret }` → **output:** `{ org_id, snapshot_id, company_data }`

- `POST /intake/start`  
  crée `project` + `matching_run` en draft

- `POST /intake/submit`  
  soumet questionnaire → met à jour `profile_json`

- `POST /chat/message`  
  **input:** `{ project_id, message }` → **output:** `{ assistant_message, profile_patch_json }`

- `POST /match/run`  
  calcule et stocke `matching_results` → **output:** `{ run_id, summary }`

- `GET /results/{run_id}` (auth required)  
  renvoie liste condensée + filtres

- `GET /subsidy/{subsidy_id}` (auth required)  
  renvoie détail + explication contextualisée

- `POST /auth/link-run` (auth required)  
  rattache un `run_id` généré avant login au user.

### 8.2 Contraintes
- Toutes les clés API (OpenAI, Pappers, Supabase service role) **uniquement côté backend**.
- Le frontend ne doit utiliser que la clé Supabase **publique** et seulement pour Auth + lecture des ressources autorisées par RLS (si applicable).

---

## 9) UI / Design (V1)
### Principes
- Parcours court, orienté action (progress bar, “3 minutes”).
- Résultats lisibles : cards + tags + filtres.
- Détail aide : sections fixes (Éligibilité / Montants / Étapes / Pièces / Conseils).

### Écrans minimum
- Landing
- SIRET input
- Fiche entreprise (préremplie)
- Questionnaire OU Chat
- Résultats preview (lock)
- Login/Signup
- Résultats complets
- Détail aide

---

## 10) Exigences non fonctionnelles
### Performance
- Lookup entreprise : < 3s (hors aléas API externes)
- Matching : < 10s sur dataset V1 (objectif)
- Chat : réponse < 5s (objectif)

### Observabilité
- Logs backend structurés (request_id, user_id, project_id, run_id)
- Logs d’erreurs (timeout API, exceptions)
- Stocker l’ID des aides utilisées pour RAG (audit)

### Qualité & tests
- Tests unitaires : parsing SIRET, normalisation, scoring.
- Tests d’intégration : pipeline intake → match → results.
- Tests RLS : accès interdit aux données d’un autre user.

---

## 11) Déploiement local (V1)
### Environnements
- `.env.local` (frontend) : uniquement variables publiques nécessaires (ex: URL supabase, anon key).
- `.env` (backend) : secrets (OpenAI, Pappers, supabase service key, etc.)

### Exécution
- Front : Next.js (dev/prod)
- Backend : FastAPI + Uvicorn
- DB/Storage/Auth : Supabase (projet déjà configuré)
- Option : Docker Compose (front + back) recommandé pour reproductibilité.

**MUST**
- Aucun secret committé dans git.
- Rotation des clés si fuite.

---

## 12) Critères d’acceptation V1 (Definition of Done)
- SIRET → données entreprise récupérées et stockées (snapshot).
- Questionnaire OU chat → `profile_json` complet/partiel stocké.
- Matching → results classés + reasons + blockers.
- Preview résultats verrouillée avant login.
- Après login : résultats + détail accessible, RLS respecté.
- L’IA n’invente pas de règles absentes de la base ; incertitudes explicites.

---

## 13) Roadmap (suggestion)
### Sprint 1 — Foundations
- Auth Supabase, RLS, schéma DB
- Onboarding SIRET + lookup backend + snapshots

### Sprint 2 — Intake & Chat
- Questionnaire + création Project Profile JSON
- Chat MVP + mise à jour profile_json

### Sprint 3 — Matching & Résultats
- Ingestion aides NAQ (format + métadonnées + embeddings)
- Matching runs + results list + pages détail + gating

### Sprint 4 — Stabilisation
- Tests, monitoring, performances, UX polish
- “Export brief” (optionnel V1.1)

---

## 14) Annexes

### 14.1 Project Profile JSON (exemple minimal)
```json
{
  "company": { "siret": "…", "naf": "…", "headcount_range": "…", "region": "Nouvelle-Aquitaine" },
  "project": {
    "categories": ["energie", "renovation"],
    "summary": "…",
    "location": { "city": "…", "department": "…", "region": "Nouvelle-Aquitaine" },
    "budget": { "min": 30000, "max": 60000 },
    "timeline": { "start_date": "2026-04-01", "duration_months": 6 },
    "maturity": "etude"
  },
  "needs": ["financement", "ingenierie"],
  "assumptions": ["Budget estimé, à confirmer"],
  "missing_info": ["Devis fournisseurs", "Partenaires tiers"]
}
14.2 Règles “difficulté dossier” (heuristique V1)

Base 1–5 selon :

nb de pièces obligatoires,

exigence d’audit/mesure d’impact,

concurrence (appel à projets vs guichet),

complexité administrative,

besoin d’acteurs tiers (expert/CCI/cabinet).