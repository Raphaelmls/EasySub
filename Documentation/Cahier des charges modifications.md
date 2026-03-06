# Cahier des charges — Modifications Base de Données (RAG → Matching industriel)
**Projet :** Semaine Entreprenariat — moteur de subventions  
**Version :** 1.0  
**Date :** 2026-03-05  
**Périmètre V0 :** Nouvelle-Aquitaine + Gironde + État (uniquement). Aucune autre région.

---

## 1. Contexte & objectif

### 1.1 Constat actuel
La base de données “source” est trop **littéraire** (textes longs), ce qui rend le matching dépendant du vocabulaire exact (ex : “pompe à chaleur” vs “efficacité énergétique”). Le RAG actuel se comporte comme un **moteur de recherche intelligent**, mais pas comme une **machine de matching éligibilité + pertinence**.

### 1.2 Objectif cible (niveau industriel)
Mettre en place une architecture “Hard Filters + Scoring IA” :
- **Hard Filters (SQL/Supabase)** : élimination déterministe des aides **non éligibles** avant toute IA.
- **IA vectorielle** : utilisée **uniquement** pour scorer la **pertinence** entre un projet (texte) et les aides déjà “hard-compatibles”.

> Résultat attendu : un système “imparable” où l’IA ne décide pas de l’éligibilité (géographie, NAF, seuils financiers…), elle ne fait que classer la pertinence projet.

---

## 2. Périmètre (V0)

### 2.1 Territoire
Inclure **exclusivement** :
- Région **Nouvelle-Aquitaine**
- Département **Gironde**
- Aides **État** (nationales)
- Aides **UE gérées via dispositifs régionaux** (si référencées dans les portails NA)

Exclure :
- Toutes aides d’autres régions / départements hors Gironde (sauf aides nationales).

### 2.2 Bénéficiaires
- Particuliers
- Entreprises (TPE/PME/ETI + start-up)
- Associations
- Collectivités

### 2.3 Types d’aides
- Subvention
- Prêt (dont taux 0)
- Avance remboursable
- Garantie
- Aide forfaitaire / prime
- Appel à projets (AAP) / Appel à manifestation d’intérêt (AMI)

---

## 3. Principes d’architecture des données

### 3.1 Séparation HARD vs FILTER
La base “source” avant vectorisation est structurée en 2 blocs :

**A) HARD (données strictes, filtrage absolu)**
- codées / numériques / listes normalisées
- filtrage SQL **avant** IA
- objectif : garantir l’éligibilité minimale

**B) FILTER (données textuelles, matching IA)**
- champs textes destinés à la vectorisation
- objectif : pertinence projet (scoring / ranking)

### 3.2 Règles de décision
1) `SQL Hard Filter` → réduit le set à une liste courte de candidats
2) `Vector Scoring` → classe les candidats par pertinence avec la description projet
3) `UI Filters` (option) → permet à l’utilisateur de forcer certains choix (ex : “Subventions uniquement”)

---

## 4. Modifications prioritaires (à implémenter immédiatement)

### M1 — Tags invisibles (mots-clés / synonymes)
**Problème :** mismatch de vocabulaire (entrepreneur vs administration).  
**Solution :** ajouter un champ `keywords` (array) contenant vocabulaire “quotidien”, acronymes et synonymes.

- **Type :** `string[]`
- **Exemples :** `"pompe à chaleur"`, `"PAC"`, `"isolation"`, `"fenêtres"`, `"toiture"`, `"chaudière"`, `"panneaux solaires"`, `"PV"`, `"audit énergétique"`.

**Règle :**
- `keywords` est **injecté dans le champ de vectorisation** (voir §7).

---

### M2 — Géographie stricte (codes INSEE + départements)
**Problème :** “geo_scope” textuel insuffisant (ambiguïtés : Loire-Atlantique / Pays de la Loire).  
**Solution :** stocker la géographie sous forme de codes.

Champs :
- `coverage.insee_region_codes : string[]` (ex : `["75"]` pour NA, `["*"]` pour national)
- `coverage.departement_codes : string[]` (ex : `["33"]`, ou `["*"]`)

**Règles :**
- Tous codes département sont des strings (ex : `"33"`, `"64"`, `"2A"`, `"2B"`).
- Le filtrage géographique est fait **en SQL**, avant IA.

---

### M3 — NAF / APE (inclusions / exclusions)
**Problème :** domaine trop large (“Économie”) ≠ secteur réellement éligible.  
**Solution :** ajouter des listes strictes d’inclusion/exclusion NAF.

Champs :
- `naf.included_prefixes : string[]` (préfixes NAF : `"41"`, `"47"`, etc.)
- `naf.excluded_prefixes : string[]`

**Règles :**
- Match “préfixe” : si le NAF utilisateur commence par un préfixe exclu → rejet.
- Si `included_prefixes` non vide : le NAF utilisateur doit correspondre à au moins un préfixe.

---

### M4 — Structuration financière (numérique)
**Problème :** “amount” en texte inutilisable pour un filtre.  
**Solution :** champs numériques normalisés + conservation du texte brut.

Champs (HARD) :
- `financial.project_budget_min_eur : number|null`
- `financial.project_budget_max_eur : number|null`
- `financial.aid_min_eur : number|null`
- `financial.aid_max_eur : number|null`
- `financial.intervention_rate_min_pct : number|null`
- `financial.intervention_rate_max_pct : number|null`

Champs (FILTER) :
- `amount_text_raw : string` (trace / affichage)

**Règles :**
- Si l’utilisateur renseigne un budget et que `project_budget_min_eur` existe :
  - budget utilisateur < min → rejet
- Si `aid_type_clear = Prêt` et que l’utilisateur coche “subventions only” → rejet UI/SQL.

---

### M5 — Type d’aide clair
**Problème :** `nature_ids` non exploitable sans table de correspondance.  
**Solution :** champ texte normalisé.

Champ :
- `aid_type_clear : enum` (Subvention, Prêt, Avance remboursable, Garantie, Aide forfaitaire, Appel à projets)

**Règles :**
- Valeur obligatoire, unique par fiche (si multi-natures, créer 2 entrées ou une entrée + variantes).

---

## 5. Schéma de données cible (source avant vectorisation)

### 5.1 Identifiants & métadonnées
- `id : string` (unique, stable)
- `source.authority : enum` (`REGION_NA` | `DEPT_GIRONDE` | `ETAT` | `UE_VIA_REGION`)
- `source.url : string` (lien officiel à jour)
- `source.last_verified_date : YYYY-MM-DD`
- `status : enum` (`ACTIVE` | `INACTIVE` | `ARCHIVED`)

### 5.2 Bloc HARD (filtrage)
- `hard.domain_primary : string` (emploi, écologie, insertion, numérique…)
- `hard.coverage.insee_region_codes : string[]`
- `hard.coverage.departement_codes : string[]`
- `hard.beneficiaries : string[]` (Particulier/Entreprise/Association/Collectivité)
- `hard.naf.included_prefixes : string[]`
- `hard.naf.excluded_prefixes : string[]`
- `hard.company_size : string|null` (TPE/PME/ETI/Start-up)
- `hard.headcount_max : number|null`
- `hard.turnover_or_balance_max_eur : number|null`
- `hard.financial.*` (cf. M4)
- `hard.aid_type_clear : string` (cf. M5)
- `hard.aid_form : string` (Guichet, AAP, AMI, Catalogue, Prêt bancaire…)

### 5.3 Bloc FILTER (vectorisable)
- `filter.title : string`
- `filter.description_short : string|null`
- `filter.eligibility_text : string`
- `filter.required_documents_known : string[]`
- `filter.application_process : string|null`
- `filter.keywords : string[]` (cf. M1)

### 5.4 Champ de vectorisation (dérivé)
- `computed.vector_text : string` (généré via script : cf. §7)

---

## 6. Pipeline de traitement (ETL / normalisation)

### 6.1 Entrées
- Données brutes (scraping / saisie) depuis sources officielles NA + Gironde + État.
- Données entreprise via SIRET (API type Pappers + données NAF/APE).

### 6.2 Étapes de normalisation (Python)
1) **Nettoyage texte** (trim, uniformisation accents/ponctuation)
2) **Normalisation géographique**
   - convertir libellés → codes (INSEE région / département)
3) **Normalisation NAF**
   - stocker le NAF complet utilisateur (ex: `"47.11D"`)
   - gérer prefix matching (`"47"`, `"47.1"`, etc.)
4) **Extraction financière**
   - parsing de fourchettes (ex: “5 000 à 30 000 €”) → min/max
   - parsing de taux (ex: “jusqu’à 50%”) → `intervention_rate_max_pct`
5) **Génération keywords**
   - ruleset manuel + enrichissement synonymes
6) **Génération `vector_text`**
   - concaténation normalisée (cf. §7)

### 6.3 Sorties
- JSON validé au schéma
- versioning (date / hash)
- logs d’erreurs (montants non parsés, zones ambiguës, etc.)

---

## 7. Indexation & recherche

### 7.1 Hard Filters (SQL / Supabase)
Avant toute requête vectorielle, appliquer :
- géographie (region + département)
- bénéficiaire
- NAF inclus/exclus
- seuils financiers (budget projet)
- type d’aide (si filtre utilisateur)

### 7.2 Vectorisation (pgvector)
- Embeddings calculés sur `computed.vector_text`
- Recherche vectorielle uniquement sur les aides candidates (post-hard-filter)

### 7.3 Construction du `vector_text` (standard)
Format recommandé :
- `title`
- `description_short`
- `eligibility_text`
- `keywords` (join)
- `required_documents_known` (join)

Exemple :

vector_text = title + "\n" +
description_short + "\n" +
eligibility_text + "\n" +
"Keywords: " + ", ".join(keywords) + "\n" +
"Documents: " + ", ".join(required_documents_known)


---

## 8. Critères d’acceptation (tests)

### 8.1 Tests Hard Filters
- **Geo :** aide = `departement_codes=["13"]`, user dept=`"59"` → **jamais** transmise à l’IA.
- **NAF exclusion :** aide exclude `["64"]` (finance), user NAF=`"64.19Z"` → rejet.
- **Budget :** aide min projet=100000, user budget=5000 → rejet.
- **Type :** user “Subventions uniquement”, aide type “Prêt” → rejet.

### 8.2 Tests vectoriels (pertinence)
- user texte : “installer une pompe à chaleur” doit remonter aides “efficacité énergétique” grâce aux `keywords=["pompe à chaleur","PAC"]`.

### 8.3 Tests de cohérence data
- Tous liens `source.url` non vides
- Tous `aid_type_clear` ∈ enum
- Codes département conformes (`2A`,`2B` autorisés)
- `last_verified_date` renseigné

---

## 9. Migration depuis l’existant

### 9.1 Mapping (ancien → nouveau)
- `geo_scope` → `hard.coverage.*`
- `amount` texte → `filter.amount_text_raw` + parse → `hard.financial.*`
- `nature_ids` → `hard.aid_type_clear` (via table de correspondance, puis suppression de la dépendance)

### 9.2 Stratégie
- Phase 1 : ajout des nouveaux champs, maintien des anciens (compat)
- Phase 2 : remplissage automatique (scripts) + revue manuelle
- Phase 3 : dépréciation des champs anciens

---

## 10. Non-fonctionnel (qualité / maintenance)

- **Auditabilité :** chaque aide a un `source.url` officiel + date de vérification.
- **Mise à jour :** script de refresh planifié (hebdo ou mensuel) + détection changements.
- **Robustesse :** logs et quarantaines pour fiches non parsables.
- **Extensibilité :** modèle compatible futur “France entière” (multi-régions + national).

---

## 11. Livrables

1) `Cahier_des_charges_modifications_bdd.md` (ce document)
2) `schema_aides_v0.json` (JSON Schema de validation)
3) `aides_nouvelle_aquitaine_v0.json` (dataset V0)
4) Scripts Python :
   - `normalize_geo.py`
   - `parse_financial.py`
   - `build_vector_text.py`
   - `validate_schema.py`
5) Requêtes SQL (exemples) :
   - `hard_filter.sql`
   - `vector_search.sql`

---