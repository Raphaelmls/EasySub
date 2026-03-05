# RÈGLES_DEV_IA.md — Règles de code & bonnes pratiques (Projet Subventions V1)

## 0) Objectif de ce document
Ce fichier définit **les règles que l’IA doit suivre** lorsqu’elle génère/modifie du code pour notre projet :
- Frontend : **Next.js (TypeScript)**
- Backend : **Python (API)**
- Base : **Supabase (Postgres + pgvector)**
- Produit : appli d’onboarding (SIRET + enrichissement via API type Pappers), questionnaire projet, RAG/chat, résultats, suivi de dossiers, génération/pré-remplissage de documents.

Règle n°1 : **si une règle ci-dessous entre en conflit avec une décision explicite du repo (README/Architecture), le repo gagne**.

---

## 1) Principes non négociables
1. **Lisibilité > astuce** : code compréhensible, nommage explicite, fonctions courtes.
2. **Validation stricte des entrées** (frontend + backend). Ne jamais faire confiance au client.
3. **Types partout** : TypeScript strict côté front, Pydantic côté back.
4. **Erreurs gérées** : pas d’exception silencieuse, pas de `try/except: pass`.
5. **Secrets jamais en dur** (API keys, tokens). Utiliser `.env` et variables d’environnement.
6. **Pas de logique métier dans l’UI** : la logique vit côté backend (ou couche “domain” côté front si besoin).
7. **Traçabilité** : logs structurés + IDs de corrélation, pour diagnostiquer vite.

---

## 2) Structure de repo (référence)
Recommandé (monorepo simple) :
- `/apps/web` : Next.js
- `/apps/api` : Python API (FastAPI conseillé)
- `/packages/shared` : schémas/contrats partagés (optionnel)
- `/infra` : scripts Supabase, migrations, doc d’ops
- `/docs` : specs, architecture, règles

**Règle IA** : ne pas mélanger front/back dans les mêmes dossiers.

---

## 3) Qualité automatique (format / lint / tests)
### 3.1 Python (API)
- Format : `ruff format` (ou `black` si choisi)
- Lint : `ruff`
- Types : `mypy` (ou `pyright`)
- Tests : `pytest`
- HTTP : `fastapi` + `uvicorn`
- Config : centraliser dans `pyproject.toml`

**Règle IA** : tout code Python doit être compatible avec ces outils (pas de patterns qui cassent le lint/typecheck).

### 3.2 Next.js (Web)
- TypeScript : `"strict": true`
- Lint : `eslint` (config Next)
- Format : `prettier`
- Tests : `vitest` (unit) + `playwright` (e2e) si possible

**Règle IA** : pas de `any` par défaut. Si inévitable, commenter pourquoi + TODO.

---

## 4) Gestion des secrets & configuration
### 4.1 Environnement
- `.env.local` (web) et `.env` (api) **non commités**
- Exemple : `.env.example` commitée (sans secrets)
- Côté web : seules les variables `NEXT_PUBLIC_*` peuvent aller au client.

### 4.2 Règles anti-fuite
- Interdiction : coller une clé API dans le code, les logs, ou un fichier doc.
- Si une clé a déjà été partagée par erreur : **rotation immédiate** (révoquer/regénérer).

**Erreurs fréquentes à anticiper**
- “Ça marche en local mais pas en prod” → variable absente, nom différent, ou non exposée (`NEXT_PUBLIC` manquant).
- “Supabase key leak” → service-role utilisée côté client (interdit).

---

## 5) Conventions de code (générales)
### 5.1 Nommage
- Fonctions : `verb_object` (`fetch_company`, `create_case`)
- Variables bool : `is_`, `has_`, `can_`
- Constants : `UPPER_SNAKE_CASE` (Python) / `SCREAMING_SNAKE_CASE` (TS)

### 5.2 Fonctions courtes
- Max ~50 lignes (hors parsing/DTO) ; sinon refactor en sous-fonctions.
- 1 fonction = 1 responsabilité.

### 5.3 Commentaires
- Commenter **le “pourquoi”**, pas le “quoi”.
- Pour logique sensible (éligibilité, scoring, mapping) : ajouter exemples et cas limites.

---

## 6) Backend Python — règles d’API (FastAPI)
### 6.1 Contrats API
- Entrées/sorties **uniquement via modèles Pydantic**.
- Statuts HTTP cohérents :
  - 200/201 OK
  - 400 validation (données invalides)
  - 401/403 auth
  - 404 not found
  - 409 conflit (doublon SIRET, etc.)
  - 429 rate limit
  - 500 erreur non prévue (log + message générique)

### 6.2 Validation & normalisation SIRET
- Toujours :
  - trim
  - vérifier longueur/format
  - vérifier clé Luhn si applicable (SIRET)
- Ne jamais appeler l’API externe (Pappers) avant validation.

**Erreurs fréquentes**
- SIRET avec espaces, `FR` prefix, caractères invisibles → normaliser systématiquement.
- Doublons : même SIRET avec formats différents → stocker une version canonique.

### 6.3 Résilience API externes (Pappers ou équivalent)
- Timeout (ex: 5–10s)
- Retry limité (ex: 1–2) sur erreurs réseau/5xx
- Circuit breaker “soft” si trop d’échecs
- Backoff exponentiel
- Cache (si autorisé) pour éviter re-hit

**Erreurs fréquentes**
- Rate limit (429) → respecter `Retry-After`, mettre en file si besoin.
- Réponses partielles / champs manquants → code défensif + fallback.

### 6.4 Logs & traçabilité
- Log structuré (json) avec :
  - `request_id`
  - `user_id` (si connecté)
  - `siret` (masqué si nécessaire)
  - latence
  - endpoint
- En cas d’exception : log stacktrace côté serveur, **message neutre côté client**.

---

## 7) Base de données Supabase (Postgres + pgvector)
### 7.1 Migrations
- Toute évolution de schéma = migration (pas de “modif à la main” non tracée).
- Prévoir rollback (au moins conceptuellement).

### 7.2 RLS (Row Level Security)
- Tables user-facing : **RLS activée par défaut**
- Policies minimales : lecture/écriture uniquement sur les lignes de l’utilisateur.

**Erreurs fréquentes**
- “Ça marche avec la service-role mais pas avec l’utilisateur” → policy RLS manquante ou trop stricte.
- “Données visibles entre users” → policy trop permissive.

### 7.3 pgvector (embeddings)
- Règles :
  - **dimension fixe** (dépend du modèle d’embedding) ; ne jamais mélanger.
  - Stocker `embedding_model` en metadata.
  - Index vectoriel (IVFFLAT/HNSW selon choix) + `ANALYZE`.

**Erreurs fréquentes**
- Changer de modèle d’embedding → dimensions incompatibles → requêtes cassées.
- Mauvais `distance` (cosine vs l2) → résultats incohérents.

---

## 8) Pipeline RAG / Chat — règles strictes
### 8.1 Ingestion
- Conserver :
  - fichier brut (ou hash)
  - texte extrait
  - chunks + metadata (`source`, `page`, `section`, `created_at`)
- Chunking :
  - taille stable (ex: 500–1200 tokens)
  - overlap (ex: 10–20%)
  - éviter de couper au milieu d’une phrase si possible

### 8.2 Recherche (retrieval)
- Toujours retourner :
  - topK chunks (ex: 4–10)
  - score
  - citations (source/page)
- Ajouter un “rerank” (optionnel) si qualité insuffisante.

### 8.3 Génération (LLM)
- Règle : **répondre uniquement avec les sources** (RAG “strict”).
- Si sources insuffisantes : répondre “info non trouvée dans la base” + proposer d’ajouter des docs.
- Pas d’invention de dispositifs d’aide/subvention : si pas dans DB, on le dit.

**Erreurs fréquentes**
- Hallucination : prompt trop permissif → imposer “If not in context, say you don’t know”.
- Contexte trop long → dépassement tokens → tronquer intelligemment + limiter K.
- Mauvaise extraction PDF (tableaux, colonnes) → stocker version corrigée ou parse spécialisé.

---

## 9) Frontend Next.js — règles UI & data
### 9.1 Data fetching
- Un seul “point de vérité” : le backend.
- Les appels doivent être typés + validés (ex: `zod` côté front).
- Gérer états : loading, empty, error, retry.

### 9.2 Formulaires (onboarding SIRET + projet)
- Validation immédiate (client) + validation finale (serveur).
- Messages d’erreur actionnables.
- Prévenir double-submit (bouton disabled + idempotency).

**Erreurs fréquentes**
- “Ça clique 2 fois” → deux dossiers créés → ajouter idempotency key côté back.
- “Je perds mes réponses” → persister local (draft) ou autosave.

---

## 10) Sécurité (minimum requis)
1. Auth : Supabase Auth (ou équivalent), sessions sécurisées.
2. Service-role : **uniquement backend**, jamais exposée au client.
3. Upload de docs :
   - whitelist mime types
   - limite taille
   - antivirus si possible (ou au minimum stockage isolé)
4. Anti-abus :
   - rate limit endpoints IA
   - quotas par utilisateur
5. Données sensibles :
   - minimiser ce qui est stocké
   - masquage dans logs

---

## 11) Gestion des erreurs & “failsafe”
### 11.1 Règle d’or
Tout échec doit :
- être **détecté**
- être **loggé**
- produire une **réponse utilisateur claire**
- ne pas casser l’état (transaction / rollback)

### 11.2 Patterns recommandés
- Transactions DB pour opérations multi-étapes.
- “Sagas” légères : si étape 3 échoue, annuler/neutraliser étape 1–2 ou marquer “incomplete”.
- File/queue (optionnel) pour embeddings/doc processing si trop lent.

---

## 12) Tests (minimum viable)
### 12.1 Backend
- Tests unitaires sur :
  - validation SIRET
  - parsing projet
  - sélection aides (filtrage/éligibilité)
  - RAG retrieval (au moins non-régression)
- Tests d’intégration :
  - endpoints clés
  - DB (schema + RLS policies)

### 12.2 Frontend
- Tests composants critiques (forms)
- E2E (happy path onboarding → résultats)

**Erreurs fréquentes**
- “Ça casse après une refactor” → absence de tests de non-régression sur l’éligibilité.

---

## 13) Performance & coûts (IA)
- Mettre en cache :
  - enrichissement entreprise (si légal)
  - embeddings (hash du chunk)
  - réponses fréquentes (si strictement basées sur docs)
- Limiter :
  - taille des prompts
  - nombre de chunks
  - fréquence d’appels

**Erreurs fréquentes**
- Explosion coûts : pas de cache + re-embedding à chaque run.
- Latence : traitement PDF synchrone → déplacer en async/queue.

---

## 14) Checklist “Definition of Done” (à respecter)
Avant de considérer une feature terminée, l’IA doit vérifier :
- [ ] Code formaté + lint OK
- [ ] Types OK (TS strict / mypy)
- [ ] Erreurs gérées + messages utilisateur propres
- [ ] Aucun secret dans code/logs/docs
- [ ] Migration si schéma modifié
- [ ] RLS/policies validées si table user-facing
- [ ] Tests minimum ajoutés/ajustés
- [ ] Logs utiles (request_id, latence, contexte)
- [ ] Cas limites listés (invalid SIRET, API down, rate limit, doc illisible)

---

## 15) Cas limites à anticiper systématiquement (liste rapide)
- SIRET invalide / vide / espaces / caractères cachés
- API enrichissement en panne / lente / 429
- Utilisateur non connecté essaye d’accéder aux résultats
- Doublons de dossier (double clic, refresh)
- Changement de modèle d’embedding (dimension)
- PDF scanné (texte introuvable) → ingestion échoue proprement
- Chunking qui coupe des tableaux → retrieval incohérent
- RLS bloque une requête en prod
- Token limit LLM → réponse tronquée / crash
- Inputs inattendus (emoji, accents, caractères spéciaux)
- Timezone / dates (Europe/Paris) dans les délais d’appels à projets

---

## 16) Règle finale (comportement attendu de l’IA)
Quand tu codes :
1) **tu expliques brièvement** la structure et les choix,
2) **tu écris le code** conforme aux règles,
3) **tu fournis une mini-checklist** des tests/commandes à lancer,
4) **tu cites les risques** (2–3 max) + comment les éviter.