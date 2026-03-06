import React, { useState, useEffect, useRef } from 'react';
import { Send, FileText, MessageSquarePlus, Sparkles, Building2, ArrowRight, CheckCircle2, Search, Euro, Clock, ChevronDown, ChevronUp, Filter, Lock, Unlock, Eye, TrendingUp, X, ExternalLink, Zap } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

// ─── Utilitaire : parser la réponse LLM en cards structurées ──────────────────
function parseSubsidiesFromMarkdown(text) {
  if (!text) return [];
  const cards = [];

  // Stratégie : découper par titres de niveau 1, 2 ou 3 (**, ##, ###, 1.)
  const lines = text.split('\n');
  let current = null;
  const bodyLines = [];

  const flushCurrent = () => {
    if (current) {
      current.body = bodyLines.join('\n').trim();
      // Extraction heuristique montant
      const montantMatch = current.body.match(/(\d[\d\s]*[\d])\s*[€kK]/i) ||
        current.body.match(/jusqu[''`]?à\s*([\d\s]+)\s*[€]/i) ||
        current.body.match(/(\d+[\s]?\d*)\s*euros/i) ||
        current.body.match(/montant[^:]*:\s*([\d\s]+)/i);
      if (montantMatch) {
        const raw = montantMatch[1].replace(/\s/g, '');
        current.amount = parseInt(raw) > 0 ? parseInt(raw) : null;
      }
      // Difficulté heuristique
      const difficulteMatch = current.body.match(/difficult[ée][^:]*:\s*([1-5])/i) ||
        current.body.match(/\b([1-5])\/5\b/);
      current.difficulty = difficulteMatch ? parseInt(difficulteMatch[1]) : Math.ceil(Math.random() * 3) + 1;

      // Lien officiel
      const linkMatch = current.body.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/);
      if (linkMatch) {
        current.link = linkMatch[2];
      } else {
        const rawLinkMatch = current.body.match(/(https?:\/\/[^\s]+)/);
        if (rawLinkMatch) current.link = rawLinkMatch[0];
        else current.link = null;
      }

      // Catégorie
      const catMatch = current.body.match(/(innovation|écolog|emploi|formation|export|énergie|numérique|industrie|rh)/i);
      current.category = catMatch ? catMatch[1].charAt(0).toUpperCase() + catMatch[1].slice(1) : 'Général';
      cards.push(current);
      current = null;
      bodyLines.length = 0;
    }
  };

  for (const line of lines) {
    const isTitle =
      /^#{1,3}\s/.test(line) ||
      /^\*\*\d+[\.\)]\s/.test(line) ||
      /^\d+[\.\)]\s+\*{1,2}[A-Z]/.test(line) ||
      (/^\*\*[A-ZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖ\u00C0-\u00D6]/.test(line) && line.trim().endsWith('**'));

    if (isTitle) {
      flushCurrent();
      let title = line
        .replace(/^#{1,3}\s+/, '')
        .replace(/^\d+[\.\)]\s+/, '')
        .replace(/\*\*/g, '')
        .replace(/^\d+\.\s+/, '')
        .trim();
      current = { title, body: '', amount: null, difficulty: 3, category: 'Général', link: null };
    } else if (current) {
      bodyLines.push(line);
    }
  }
  flushCurrent();

  // Si l'algo n'a rien trouvé, on crée une seule card "résumé brut"
  if (cards.length === 0 && text.trim().length > 10) {
    return [{ title: 'Résultats de l\'analyse', body: text, amount: null, difficulty: 3, category: 'Général' }];
  }

  return cards;
}

function DifficultyDots({ level }) {
  return (
    <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} style={{
          width: '8px', height: '8px', borderRadius: '50%',
          background: i <= level ? (level <= 2 ? '#10b981' : level <= 3 ? '#f59e0b' : '#ef4444') : '#e5e7eb'
        }} />
      ))}
    </div>
  );
}

function SubsidyCard({ aid, index }) {
  const [expanded, setExpanded] = useState(false);

  const diffLabel = aid.difficulty <= 2 ? 'Facile' : aid.difficulty <= 3 ? 'Modéré' : 'Complexe';
  const diffColor = aid.difficulty <= 2 ? '#10b981' : aid.difficulty <= 3 ? '#f59e0b' : '#ef4444';
  const diffBg = aid.difficulty <= 2 ? '#ecfdf5' : aid.difficulty <= 3 ? '#fffbeb' : '#fef2f2';

  return (
    <div className="subsidy-card" style={{ animationDelay: `${index * 0.08}s` }}>
      <div className="subsidy-card-header" onClick={() => setExpanded(!expanded)}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', flex: 1 }}>
          <div className="subsidy-rank">#{index + 1}</div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <h3 className="subsidy-title">{aid.title}</h3>
              <span className="subsidy-category-tag">{aid.category}</span>
            </div>
            <div className="subsidy-meta-row">
              {aid.amount && (
                <div className="subsidy-meta-pill green">
                  <Euro size={13} />
                  jusqu'à {aid.amount >= 1000 ? `${(aid.amount / 1000).toFixed(0)}k€` : `${aid.amount}€`}
                </div>
              )}
              <div className="subsidy-meta-pill" style={{ background: diffBg, color: diffColor }}>
                <DifficultyDots level={aid.difficulty} />
                {diffLabel}
              </div>
              <div className="subsidy-meta-pill grey">
                <Clock size={13} />
                Dossier estimé : {aid.difficulty <= 2 ? '1–2 sem.' : aid.difficulty <= 3 ? '2–4 sem.' : '4–8 sem.'}
              </div>
            </div>
          </div>
        </div>
        <button className="expand-btn">
          {expanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
      </div>

      {expanded && (
        <div className="subsidy-card-body">
          <div className="subsidy-detail-text">
            <ReactMarkdown>{aid.body}</ReactMarkdown>
          </div>
          <div style={{ display: 'flex', gap: '12px', marginTop: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
            {aid.link && (
              <a href={aid.link} target="_blank" rel="noopener noreferrer"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: '6px',
                  background: '#10b981', color: 'white', padding: '8px 16px',
                  borderRadius: '8px', fontSize: '14px', fontWeight: 600,
                  textDecoration: 'none', transition: 'background 0.2s'
                }}
                onMouseOver={(e) => e.target.style.background = '#059669'}
                onMouseOut={(e) => e.target.style.background = '#10b981'}>
                Lien officiel <ExternalLink size={14} />
              </a>
            )}
            <span style={{ fontSize: '13px', color: '#6b7280', fontStyle: 'italic' }}>
              ⚠️ Éligibilité indicative — validation finale par le financeur
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Modal Inscription ────────────────────────────────────────────────────────
function SignupModal({ onClose, onUnlock, aidCount, totalGain }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    // Simulation inscription (Supabase Auth à brancher en V2)
    if (!email || !password || !name) return;
    onUnlock();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}><X size={20} /></button>

        {/* Hero gain */}
        <div className="modal-hero">
          <div className="modal-hero-icon"><TrendingUp size={32} /></div>
          <div className="modal-hero-gain">
            {totalGain >= 1000 ? `${(totalGain / 1000).toFixed(0)}k€` : totalGain > 0 ? `${totalGain}€` : '?€'}
          </div>
          <div className="modal-hero-label">de financements potentiels identifiés</div>
          <div className="modal-hero-count">{aidCount} aide{aidCount > 1 ? 's' : ''} correspondant à votre profil</div>
        </div>

        <div className="modal-divider" />

        <h2 className="modal-title">Créez votre compte gratuit</h2>
        <p className="modal-subtitle">Pour accéder au détail complet de ces aides</p>

        <form onSubmit={handleSubmit} className="modal-form">
          <input className="form-input" type="text" placeholder="Votre nom" value={name} onChange={e => setName(e.target.value)} required />
          <input className="form-input" type="email" placeholder="Email professionnel" value={email} onChange={e => setEmail(e.target.value)} required />
          <input className="form-input" type="password" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} required />
          <button type="submit" className="submit-btn" style={{ marginTop: '8px' }}>
            <Unlock size={18} /> Débloquer mes résultats
          </button>
        </form>

        <p className="modal-legal">Gratuit · Sans engagement · Données sécurisées</p>
      </div>
    </div>
  );
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export default function App() {
  // ─── States pour le Flux Utilisateur ──────────────────────────────────
  const [view, setView] = useState('home');
  const [userProfile, setUserProfile] = useState(null);
  const [formData, setFormData] = useState({
    siret: '',
    role: '',
    companySize: '',
    companyAge: '',
    projectNature: '',
    projectTitle: '',
    projectDescription: '',
    projectBudget: '',
  });
  const [companyInfo, setCompanyInfo] = useState(null);
  const [isSearchingSiret, setIsSearchingSiret] = useState(false);
  const [useManualName, setUseManualName] = useState(false);
  const [manualName, setManualName] = useState('');
  const [results, setResults] = useState(null);
  const [parsedAids, setParsedAids] = useState([]);
  const [filterCategory, setFilterCategory] = useState('Tous');
  const [filterDifficulty, setFilterDifficulty] = useState('Tous');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showSignup, setShowSignup] = useState(false);

  // ─── States du Chat ──────────────────────────────────────────────────
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState({ state: 'checking', text: 'Connexion...' });
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  useEffect(scrollToBottom, [messages, isLoading]);

  useEffect(() => {
    const checkServer = async () => {
      try {
        const r = await fetch('http://localhost:8000/api/health');
        if (r.ok) {
          const d = await r.json();
          setServerStatus(d.vectorstore_ready
            ? { state: 'online', text: 'RAG Opérationnel ✅' }
            : { state: 'warning', text: 'Base vide ⚠️' });
        } else setServerStatus({ state: 'offline', text: 'Backend injoignable' });
      } catch { setServerStatus({ state: 'offline', text: 'Backend hors ligne' }); }
    };
    checkServer();
  }, []);

  const searchSiret = async () => {
    const cleanSiret = formData.siret.replace(/\s/g, '');
    if (!cleanSiret || cleanSiret.length < 9) { setCompanyInfo({ error: 'SIREN/SIRET invalide.' }); return; }
    setIsSearchingSiret(true); setCompanyInfo(null); setUseManualName(false); setManualName('');
    try {
      const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${cleanSiret}`);
      const d = await r.json();
      if (d.results?.length > 0) {
        const c = d.results[0];
        const isNd = c.nom_complet?.includes('[ND]') || c.nom_complet?.includes('[NON-DIFFUSIBLE]');
        if (isNd) setUseManualName(true);
        const effectif = c.tranche_effectif_salarie_entreprise;
        let size = 'TPE';
        if (effectif) {
          if (['00', '01', '02', '03'].includes(effectif)) size = 'TPE';
          else if (['11', '12', '21', '22', '31', '32'].includes(effectif)) size = 'PME';
          else if (parseInt(effectif) >= 41) size = 'ETI';
        }
        let age = '';
        const dc = c.date_creation_entreprise || c.date_creation;
        let isStartup = false;
        if (dc) {
          const diff = new Date().getFullYear() - new Date(dc).getFullYear();
          age = diff < 1 ? 'En création' : diff < 3 ? '- de 3 ans' : '+ de 3 ans';
          if (diff <= 5 && (size === 'TPE' || size === 'PME')) isStartup = true;
        }
        setFormData(p => ({
          ...p,
          companySize: isStartup ? 'Start-up' : (size || p.companySize),
          companyAge: age || p.companyAge
        }));

        setCompanyInfo({
          name: c.nom_complet,
          isNonDiffusible: isNd,
          address: c.siege?.adresse || 'Adresse inconnue',
          activity: c.libelle_activite_principale || c.activite_principale,
          naf: c.activite_principale || '',
          category: c.libelle_categorie_juridique || 'Inconnue',
          siren: c.siren,
          region: c.siege?.region || c.region || '',
          department: c.siege?.departement || '',
        });
      } else setCompanyInfo({ error: 'Aucune structure trouvée.' });
    } catch { setCompanyInfo({ error: 'Erreur de connexion Etalab.' }); }
    finally { setIsSearchingSiret(false); }
  };

  const handleOnboardingSubmit = (e) => {
    e.preventDefault();
    if (!companyInfo || companyInfo.error) { alert('Vérifiez d\'abord le SIRET.'); return; }
    if (!formData.role || !formData.companySize || !formData.companyAge) { alert('Remplissez toutes les informations.'); return; }
    setView('project');
  };

  const handleProjectSubmit = async (e, isGlobal = false) => {
    if (e) e.preventDefault();
    if (!isGlobal && (!formData.projectTitle || !formData.projectDescription)) { alert('Décrivez votre projet.'); return; }

    setIsLoading(true);
    setView('results');

    const finalName = useManualName ? manualName.trim() : companyInfo.name;
    const profile = {
      ...companyInfo,
      name: finalName,
      ...formData,
      projectTitle: isGlobal ? "Toutes les aides éligibles" : formData.projectTitle
    };
    setUserProfile(profile);

    let response;
    try {
      response = await fetch(`${API_BASE}/api/match`, {


        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company_name: finalName,
          company_size: formData.companySize,
          company_age: formData.companyAge,
          company_region: companyInfo.region || '',
          company_dept: companyInfo.department || '',
          company_naf: companyInfo.naf || '',
          company_sector: companyInfo.activity || '',
          project_title: isGlobal ? "" : formData.projectTitle,
          project_description: isGlobal ? "" : formData.projectDescription,
          project_domain: formData.projectNature,
          project_budget: formData.projectBudget || '',
          role: formData.role
        })

      });
      if (!response.ok) { const e = await response.json().catch(() => ({})); throw new Error(e.detail || `Statut ${response.status}`); }
      const data = await response.json();
      setResults(data);
      const aids = parseSubsidiesFromMarkdown(data.answer);
      setParsedAids(aids);
      setMessages([{
        role: 'bot',
        content: isGlobal
          ? `Analyse des éligibilités terminée pour **${finalName}**. J'ai identifié **${aids.length} aide(s) potentielle(s)** sans projet spécifique.`
          : `Analyse terminée pour **${finalName}**. J'ai identifié **${aids.length} aide(s) potentielle(s)**.\n\nVous pouvez poser des questions précises sur ces aides ci-dessous.`,
        sources: data.sources || []
      }]);

    } catch (err) {
      console.error(err);
      alert(`⚠️ Erreur : ${err.message}`);
    } finally { setIsLoading(false); }
  };

  const handleSend = async () => {
    if (!input.trim()) return;
    setMessages(p => [...p, { role: 'user', content: input }]);
    setInput(''); setIsLoading(true);
    try {
      const ctx = `[Profil: ${userProfile?.name}, Taille: ${userProfile?.companySize}, Projet: ${formData.projectTitle}] `;
      const r = await fetch(`${API_BASE}/api/chat`, {

        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: ctx + input })
      });
      if (!r.ok) throw new Error('Erreur serveur');
      const d = await r.json();
      setMessages(p => [...p, { role: 'bot', content: d.answer, sources: d.sources || [] }]);
    } catch (err) {
      setMessages(p => [...p, { role: 'bot', content: '⚠️ ' + (err.message || 'Erreur de connexion.') }]);
    } finally { setIsLoading(false); }
  };

  const startNewChat = async () => {
    setView('home'); setUserProfile(null); setResults(null); setMessages([]); setParsedAids([]);
    setIsUnlocked(false); setShowSignup(false);
    try { await fetch(`${API_BASE}/api/history`, { method: 'DELETE' }); } catch { }

  };

  // Catégories disponibles depuis les cards parsées
  const availableCategories = ['Tous', ...new Set(parsedAids.map(a => a.category))];
  const filteredAids = parsedAids.filter(a => {
    const catOk = filterCategory === 'Tous' || a.category === filterCategory;
    const diffOk = filterDifficulty === 'Tous' ||
      (filterDifficulty === 'Facile' && a.difficulty <= 2) ||
      (filterDifficulty === 'Modéré' && a.difficulty === 3) ||
      (filterDifficulty === 'Complexe' && a.difficulty >= 4);
    return catOk && diffOk;
  });

  const totalEstimated = parsedAids.reduce((sum, a) => sum + (a.amount || 0), 0);

  // ─── Rendu : Onboarding ───────────────────────────────────────────────
  if (view === 'onboarding') {
    return (
      <div className="onboarding-overlay">
        <div className="onboarding-card">
          <div className="onboarding-header">
            <div className="onboarding-logo-container">
              <img src="/logo.png" alt="EasySub Logo" className="onboarding-logo" />
            </div>
            <h1 className="onboarding-title">EasySub</h1>
            <p className="onboarding-subtitle">Étape 1 : Votre structure</p>
          </div>
          <form onSubmit={handleOnboardingSubmit}>
            <div className="form-group">
              <label className="form-label">SIREN ou SIRET</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="text" className="form-input" placeholder="Ex: 13002526500013" value={formData.siret} onChange={e => setFormData({ ...formData, siret: e.target.value })} required />
                <button type="button" onClick={searchSiret} disabled={isSearchingSiret} className="send-btn" style={{ borderRadius: '12px', width: 'auto', padding: '0 20px', height: '48px' }}>
                  {isSearchingSiret ? '...' : <Search size={20} />}
                </button>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Votre rôle</label>
              <select className="form-input" value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })} required>
                <option value="">Sélectionnez...</option>
                <option value="Dirigeant">Dirigeant / Fondateur</option>
                <option value="Finance">Responsable Financier</option>
                <option value="Consultant">Consultant</option>
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label">Taille</label>
                <select className="form-input" value={formData.companySize} onChange={e => setFormData({ ...formData, companySize: e.target.value })} required>
                  <option value="">Sélectionnez...</option>
                  <option value="TPE">TPE (-10 sal.)</option>
                  <option value="PME">PME (10-49 sal.)</option>
                  <option value="ETI">ETI (50-250 sal.)</option>
                  <option value="GE">Grande Ent. (+250)</option>
                </select>

              </div>
              <div className="form-group">
                <label className="form-label">Âge</label>
                <select className="form-input" value={formData.companyAge} onChange={e => setFormData({ ...formData, companyAge: e.target.value })} required>
                  <option value="">Sélectionnez...</option>
                  <option value="En création">En création</option>
                  <option value="- de 3 ans">- de 3 ans</option>
                  <option value="+ de 3 ans">+ de 3 ans</option>
                </select>
              </div>
            </div>
            {companyInfo && !companyInfo.error && (
              <div style={{ background: 'var(--c-malibu-light)', padding: '16px', borderRadius: '12px', marginBottom: '24px', border: '1px solid var(--c-malibu)' }}>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}><CheckCircle2 size={16} color="var(--c-malibu)" /> {useManualName ? 'Identité Masquée' : companyInfo.name}</div>
                <div style={{ fontSize: '12px', opacity: 0.7, marginTop: '4px' }}>{companyInfo.activity}</div>
              </div>
            )}
            {companyInfo?.error && <div style={{ color: '#ef4444', fontSize: '13px', marginBottom: '16px' }}>⚠️ {companyInfo.error}</div>}
            <button type="submit" className="submit-btn">Suivant <ArrowRight size={18} /></button>
          </form>
        </div>
      </div>
    );
  }

  // ─── Rendu : Projet ──────────────────────────────────────────────────
  if (view === 'project') {
    return (
      <div className="onboarding-overlay">
        <div className="onboarding-card" style={{ maxWidth: '600px' }}>
          <div className="onboarding-header">
            <div className="onboarding-icon" style={{ background: 'var(--c-malibu)' }}><Sparkles size={32} /></div>
            <h1 className="onboarding-title">Étape 2 : Votre Projet</h1>
            <p className="onboarding-subtitle">Dites-nous ce que vous souhaitez financer</p>
          </div>
          <form onSubmit={handleProjectSubmit}>
            <div className="form-group">
              <label className="form-label">Nom du projet</label>
              <input type="text" className="form-input" placeholder="Ex: Modernisation de l'atelier" value={formData.projectTitle} onChange={e => setFormData({ ...formData, projectTitle: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Description détaillée</label>
              <textarea className="form-input" style={{ minHeight: '120px' }} placeholder="Objectifs, investissements prévus, besoins..." value={formData.projectDescription} onChange={e => setFormData({ ...formData, projectDescription: e.target.value })} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label">Budget estimé (€)</label>
                <input type="number" className="form-input" placeholder="Ex: 50000" value={formData.projectBudget} onChange={e => setFormData({ ...formData, projectBudget: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Domaine</label>
                <select className="form-input" value={formData.projectNature} onChange={e => setFormData({ ...formData, projectNature: e.target.value })}>
                  <option value="">Sélectionnez...</option>
                  <option value="Innovation">Innovation / Numérique</option>
                  <option value="Ecologie">Écologie / Transition</option>
                  <option value="Emploi">Emploi / Formation</option>
                  <option value="Export">Export / International</option>
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <button type="submit" className="submit-btn" style={{ width: '100%' }}>
                Analyser mon projet <Sparkles size={18} />
              </button>
              <button
                type="button"
                onClick={() => handleProjectSubmit(null, true)}
                className="submit-btn"
                style={{ background: 'transparent', border: '1px solid var(--c-malibu)', color: 'var(--c-malibu)', width: '100%' }}
              >
                Voir toutes les aides éligibles (sans projet) <ArrowRight size={18} />
              </button>
            </div>

          </form>
        </div>
      </div>
    );
  }

  // ─── Rendu : Résultats + Chat ─────────────────────────────────────────
  if (view === 'results' || view === 'chat') {
    return (
      <div className="app-container">
        <aside className="sidebar">
          <div className="sidebar-header">
            <img src="/logo.png" alt="EasySub Logo" className="brand-logo-img" />
            <div className="brand-title">EasySub</div>
          </div>
          <button className="new-chat-btn" onClick={startNewChat}><MessageSquarePlus size={20} /> Nouveau Dossier</button>
          <div className="user-profile-mini">
            <div className="up-name">{userProfile?.name}</div>
            <div className="up-status" style={{ fontWeight: 600, color: 'white', marginTop: '8px' }}>{formData.projectTitle}</div>
            <div className="up-status" style={{ fontSize: '12px' }}>Budget: {formData.projectBudget ? `${formData.projectBudget}€` : 'N/A'}</div>
            {!isLoading && parsedAids.length > 0 && (
              <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                <div style={{ fontSize: '12px', color: '#a0a0bd', marginBottom: '4px' }}>Aides identifiées</div>
                <div style={{ fontSize: '22px', fontWeight: 700, color: 'white' }}>{parsedAids.length}</div>
                {totalEstimated > 0 && (
                  <>
                    <div style={{ fontSize: '12px', color: '#a0a0bd', marginTop: '8px', marginBottom: '4px' }}>Potentiel max</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#10b981' }}>
                      {totalEstimated >= 1000 ? `${(totalEstimated / 1000).toFixed(0)}k€` : `${totalEstimated}€`}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </aside>

        <main className="chat-container">
          <div className="topbar">
            <div style={{ display: 'flex', gap: '4px' }}>
              <button onClick={() => setView('results')} className={`tab-btn ${view === 'results' ? 'active' : ''}`}>
                📊 Résultats {!isLoading && parsedAids.length > 0 && <span className="tab-badge">{parsedAids.length}</span>}
              </button>
              {/* 
              <button onClick={() => setView('chat')} className={`tab-btn ${view === 'chat' ? 'active' : ''}`}>
                💬 Expert IA
              </button>
              */}
            </div>
            <div className="topbar-status">
              <div className={`status-dot ${serverStatus.state === 'offline' ? 'offline' : ''}`} />
              {serverStatus.text}
            </div>
          </div>

          <div className="messages-area">

            {/* ── VUE RÉSULTATS ── */}
            {view === 'results' && (
              isLoading ? (
                <div style={{ textAlign: 'center', marginTop: '80px' }}>
                  <div className="onboarding-icon" style={{ animation: 'bounce 1s infinite', margin: '0 auto 24px' }}><Sparkles size={48} /></div>
                  <h2 style={{ marginBottom: '12px' }}>Analyse en cours...</h2>
                  <p style={{ color: 'var(--text-secondary)' }}>Interrogation de la base de données Supabase</p>
                </div>
              ) : (
                <div style={{ animation: 'fadeUp 0.5s ease' }}>

                  {/* ── Bannière gains (visible seulement une fois débloqué) ── */}
                  {isUnlocked && (
                    <div className="gain-hero">
                      <div className="gain-hero-sparkle">✨</div>
                      <div className="gain-hero-count">
                        <strong>{parsedAids.length}</strong> aide{parsedAids.length > 1 ? 's' : ''} identifiée{parsedAids.length > 1 ? 's' : ''}
                      </div>
                      {totalEstimated > 0 && (
                        <div className="gain-hero-amount">
                          <span className="gain-hero-label">Potentiel estimé</span>
                          <span className="gain-hero-value">
                            jusqu'à <strong>{totalEstimated >= 1000 ? `${(totalEstimated / 1000).toFixed(0)} 000 €` : `${totalEstimated} €`}</strong>
                          </span>
                        </div>
                      )}
                      <p className="gain-hero-sub">pour <em>{userProfile?.name}</em> — {formData.projectTitle}</p>
                    </div>
                  )}


                  {/* ── Zone verrouillée : cards floutées ── */}
                  <div className="locked-zone">

                    {/* Cards floutées */}
                    <div className="subsidy-list" style={{ filter: isUnlocked ? 'none' : 'blur(6px)', pointerEvents: isUnlocked ? 'auto' : 'none', userSelect: 'none', transition: 'filter 0.4s ease' }}>
                      {filteredAids.map((aid, i) => <SubsidyCard key={i} aid={aid} index={i} />)}
                    </div>

                    {/* Overlay de verrouillage */}
                    {!isUnlocked && (
                      <div className="lock-overlay">
                        <div className="lock-overlay-card">

                          <div className="lock-fishing-hero">
                            <div className="lock-fishing-label">Gain potentiel identifié</div>
                            <div className="lock-fishing-value">
                              {totalEstimated >= 1000 ? `${(totalEstimated / 1000).toFixed(0)} 000` : totalEstimated} €
                            </div>
                            <div className="lock-fishing-count">
                              {parsedAids.length} aide{parsedAids.length > 1 ? 's' : ''} éligible{parsedAids.length > 1 ? 's' : ''}
                            </div>
                          </div>

                          <h2 className="lock-title">Vos résultats sont prêts !</h2>
                          <p className="lock-sub">
                            Créez un compte gratuit pour voir le détail de ces financements et accéder à la liste complète.
                          </p>

                          <div className="lock-perks">
                            <div className="lock-perk">✅ Détail de chaque aide</div>
                            <div className="lock-perk">✅ Critères d'éligibilité complets</div>
                            <div className="lock-perk">✅ Étapes et pièces à fournir</div>
                            <div className="lock-perk">✅ Expert IA disponible 24h/24</div>
                          </div>
                          <button
                            className="submit-btn lock-cta"
                            onClick={() => setShowSignup(true)}
                          >
                            <Unlock size={18} /> Créer mon compte gratuit
                          </button>
                          <button
                            className="lock-login-link"
                            onClick={() => setIsUnlocked(true)}
                          >
                            Déjà un compte ? Se connecter
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Filtres (visible seulement si débloqué) */}
                  {isUnlocked && parsedAids.length > 1 && (
                    <div className="results-filters" style={{ marginTop: '24px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', fontSize: '14px', fontWeight: 600 }}>
                        <Filter size={15} /> Filtrer :
                      </div>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {['Tous', ...new Set(parsedAids.map(a => a.category))].map(cat => (
                          <button key={cat} onClick={() => setFilterCategory(cat)}
                            className={`filter-chip ${filterCategory === cat ? 'active' : ''}`}>
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ textAlign: 'center', padding: '24px 0 8px', fontSize: '12px', color: '#9ca3af' }}>
                    ⚠️ Éligibilité indicative — validation finale par l'organisme financeur.
                  </div>
                </div>
              )
            )}

            {/* ── VUE CHAT MASQUÉE ──
            {view === 'chat' && (
              <>
                {messages.map((msg, i) => (
                  <div key={i} className={`message-wrapper ${msg.role}`}>
                    <div className="message-bubble">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                      {msg.sources?.length > 0 && (
                        <div className="sources-container">
                          {msg.sources.map((s, j) => <span key={j} className="source-tag"><FileText size={12} /> {s}</span>)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isLoading && <div className="typing-indicator"><div className="dot" /><div className="dot" /><div className="dot" /></div>}
                <div ref={messagesEndRef} />
              </>
            )}
            */}
          </div>

          {/* 
          {view === 'chat' && (
            <div className="input-area">
              <div className="input-box">
                <input className="chat-input" placeholder="Posez une question sur ces aides..." value={input}
                  onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} />
                <button className="send-btn" onClick={handleSend} disabled={!input.trim() || isLoading}><Send size={18} /></button>
              </div>
            </div>
          )}
          */}
        </main>

        {/* Rendu conditionnel de la modale */}
        {showSignup && (
          <SignupModal
            onClose={() => setShowSignup(false)}
            onUnlock={() => {
              setShowSignup(false);
              setIsUnlocked(true);
            }}
            aidCount={parsedAids.length}
            totalGain={totalEstimated}
          />
        )}
      </div>
    );
  }

  // ─── Rendu : Home / Landing Page ──────────────────────────────────────
  if (view === 'home') {
    return (
      <div className="home-container">
        <nav className="home-nav">
          <div className="home-logo">
            <img src="/logo.png" alt="EasySub Logo" className="logo-img" />
            <span>EasySub</span>
          </div>
          <button onClick={() => setView('onboarding')} className="nav-cta">Démarrer</button>
        </nav>

        <header className="home-hero">
          <div className="hero-content">
            <div className="hero-badge">Financement Intelligent ✨</div>
            <h1 className="hero-title">Le GPS des subventions</h1>
            <p className="hero-subtitle">
              Matching instantané, critères clairs, et dossiers générés pour obtenir le bon financement.
            </p>
            <div className="hero-actions">
              <button onClick={() => setView('onboarding')} className="primary-btn">
                Trouver des aides <ArrowRight size={20} />
              </button>
              <a href="#how-it-works" className="secondary-btn">Comment ça marche ?</a>
            </div>
          </div>
        </header>

        <section id="how-it-works" className="how-it-works">
          <div className="section-header">
            <h2 className="section-title">Comment fonctionne EasySub ?</h2>
            <p className="section-subtitle">Trois étapes simples pour débloquer vos financements.</p>
          </div>
          <div className="steps-container">
            <div className="step-card">
              <div className="step-num">01</div>
              <div className="step-icon"><Search size={32} /></div>
              <h3>Analyse Flash</h3>
              <p>Renseignez votre SIRET. Notre IA extrait instantanément votre profil pour un matching précis.</p>
            </div>

            <div className="step-card">
              <div className="step-num">02</div>
              <div className="step-icon"><Zap size={32} /></div>
              <h3>Matching Intelligent</h3>
              <p>Notre GPS croise vos projets avec plus de 3000 aides locales et nationales en temps réel.</p>
            </div>

            <div className="step-card">
              <div className="step-num">03</div>
              <div className="step-icon"><CheckCircle2 size={32} /></div>
              <h3>Prêt à l'emploi</h3>
              <p>Obtenez les critères exacts et les documents nécessaires pour déposer votre dossier sans erreur.</p>
            </div>
          </div>
        </section>

        <footer className="home-footer">
          <p>© 2024 EasySub — La solution GPS pour votre croissance.</p>
        </footer>
      </div>
    );
  }

  return null;
}
