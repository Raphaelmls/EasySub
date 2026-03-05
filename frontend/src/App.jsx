import React, { useState, useEffect, useRef } from 'react';
import { Send, FileText, MessageSquarePlus, Sparkles, Building2, MapPin, Briefcase, Info, ArrowRight, CheckCircle2, Search } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

export default function App() {
  // ─── States pour le Flux Utilisateur ──────────────────────────────────
  const [view, setView] = useState('onboarding'); // 'onboarding', 'project', 'results', 'chat'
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

  // ─── States du Chat ──────────────────────────────────────────────────
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [serverStatus, setServerStatus] = useState({ state: 'checking', text: 'Connexion au serveur...' });
  const messagesEndRef = useRef(null);

  // Auto-scroll
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  useEffect(scrollToBottom, [messages, isLoading]);

  // Vérifier l'état du backend
  useEffect(() => {
    const checkServer = async () => {
      try {
        const response = await fetch('http://localhost:8000/api/health');
        if (response.ok) {
          const data = await response.json();
          if (data.vectorstore_ready) {
            setServerStatus({ state: 'online', text: 'Serveur en ligne (RAG Opérationnel)' });
          } else {
            setServerStatus({ state: 'warning', text: 'Base de données vide (Ingestion requise)' });
          }
        } else {
          setServerStatus({ state: 'offline', text: 'Backend injoignable' });
        }
      } catch (err) {
        setServerStatus({ state: 'offline', text: 'Backend hors ligne' });
      }
    };
    checkServer();
  }, []);

  const searchSiret = async () => {
    const cleanSiret = formData.siret.replace(/\s/g, '');
    if (!cleanSiret || cleanSiret.length < 9) {
      setCompanyInfo({ error: "Veuillez entrer un SIREN ou SIRET valide." });
      return;
    }

    setIsSearchingSiret(true);
    setCompanyInfo(null);
    setUseManualName(false);
    setManualName('');

    try {
      const response = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${cleanSiret}`);
      const data = await response.json();

      if (data.results && data.results.length > 0) {
        const company = data.results[0];
        let name = company.nom_complet;
        let isNd = name?.includes("[ND]") || name?.includes("[NON-DIFFUSIBLE]");

        if (isNd) setUseManualName(true);

        // --- Extraction Auto des Critères ---

        // 1. Taille (Effetif)
        let size = '';
        const effectif = company.tranche_effectif_salarie_entreprise;
        console.log("DEBUG SIRET - Tranche effectif:", effectif);
        if (effectif) {
          // Les codes INSEE sont des chaînes comme '00', '01', '11', '21', etc.
          // 00-03: TPE, 11-12: PME 10-49, 21-22: PME 50-249, 31+: GE
          if (['00', '01', '02', '03'].includes(effectif)) size = '-10';
          else if (['11', '12'].includes(effectif)) size = '10-49';
          else if (['21', '22'].includes(effectif)) size = '50-249';
          else if (parseInt(effectif) >= 31) size = '250+';
          else size = '-10'; // Par défaut TPE si c'est renseigné mais petit
        } else {
          size = '-10'; // Par défaut TPE si non renseigné (cas fréquent)
        }

        console.log("DEBUG SIRET - Taille calculée:", size);

        // 2. Âge (Date création)
        let age = '';
        const dateCreation = company.date_creation_entreprise || company.date_creation;
        console.log("DEBUG SIRET - Date création:", dateCreation);

        if (dateCreation) {
          const creationDate = new Date(dateCreation);
          const currentYear = new Date().getFullYear();
          const creationYear = creationDate.getFullYear();
          const diff = currentYear - creationYear;

          if (diff < 1) age = 'En création';
          else if (diff < 3) age = '- de 3 ans';
          else age = '+ de 3 ans';
        }

        console.log("DEBUG SIRET - Âge calculé:", age);

        setFormData(prev => ({
          ...prev,
          companySize: size || prev.companySize,
          companyAge: age || prev.companyAge
        }));

        setCompanyInfo({
          name: name,
          isNonDiffusible: isNd,
          address: company.siege?.adresse || 'Adresse inconnue',
          activity: company.libelle_activite_principale || company.activite_principale,
          category: company.libelle_categorie_juridique || 'Inconnue',
          siren: company.siren
        });
      } else {
        setCompanyInfo({ error: "Aucune structure trouvée." });
      }
    } catch (e) {
      setCompanyInfo({ error: "Erreur de connexion Etalab." });
    } finally {
      setIsSearchingSiret(false);
    }
  };

  const handleOnboardingSubmit = (e) => {
    e.preventDefault();
    if (!companyInfo || companyInfo.error) {
      alert("Veuillez d'abord vérifier le SIRET.");
      return;
    }
    if (!formData.role || !formData.companySize || !formData.companyAge) {
      alert("Veuillez remplir toutes les informations d'entreprise.");
      return;
    }
    setView('project');
  };

  const handleProjectSubmit = async (e) => {
    e.preventDefault();
    if (!formData.projectTitle || !formData.projectDescription) {
      alert("Veuillez décrire votre projet.");
      return;
    }

    setIsLoading(true);
    setView('results');

    const finalName = useManualName ? manualName.trim() : companyInfo.name;
    const profile = {
      ...companyInfo,
      name: finalName,
      ...formData
    };
    setUserProfile(profile);

    let response;
    try {
      const prompt = `[PROFIL] Structure: ${profile.name}, Taille: ${profile.companySize}, Âge: ${profile.companyAge}, Secteur: ${profile.activity}, Nature: ${profile.projectNature}. [PROJET] Titre: ${profile.projectTitle}, Budget: ${profile.projectBudget}€. Description: "${profile.projectDescription}". \n\nEn te basant uniquement sur ton catalogue de 200 aides, identifie les 3 à 5 subventions les plus pertinentes. Pour chaque aide, indique : 1. Son Nom exact, 2. Pourquoi elle correspond au projet, 3. Le montant max si disponible. Présente cela de façon élégante.`;

      response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: prompt })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Statut ${response.status}`);
      }

      const data = await response.json();
      setResults(data);

      setMessages([{
        role: 'bot',
        content: `C'est fait ! Voici les meilleures options de financement identifiées pour **${finalName}**.\n\n${data.answer}\n\n**Comment souhaitez-vous continuer ?**`,
        sources: data.sources || []
      }]);
    } catch (err) {
      const code = getErrorCode(err, response);
      console.error("Analyse Error:", err);
      alert(`⚠️ ERREUR ANALYSE\nCode : ${code}\nDétail : ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async () => {
    if (!input.trim()) return;
    const userMessage = { role: 'user', content: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      // Injection de contexte pour chaque message
      const context = `[Profil: ${userProfile.name}, Taille: ${userProfile.companySize}, Age: ${userProfile.companyAge}, Projet: ${formData.projectTitle}] `;

      const response = await fetch('http://localhost:8000/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: context + input })
      });

      if (!response.ok) throw new Error('Erreur');
      const data = await response.json();
      setMessages(prev => [...prev, { role: 'bot', content: data.answer, sources: data.sources || [] }]);
    } catch (err) {
      console.error("Chat Error:", err);
      setMessages(prev => [...prev, { role: 'bot', content: "⚠️ Désolé, je rencontre une difficulté pour répondre : " + (err.message || "Erreur de connexion.") }]);
    } finally {
      setIsLoading(false);
    }
  };

  const getErrorCode = (err, resp) => {
    if (err.message?.includes('Failed to fetch')) return 'ERR_CONN_BACKEND (Serveur éteint)';
    if (resp?.status === 503) return 'ERR_STORE_EMPTY (Base de données vide)';
    if (resp?.status === 429) return 'ERR_OPENAI_QUOTA (Plus de crédits OpenAI)';
    if (resp?.status === 500) return 'ERR_SERVER_LOGIC (Bugs SQL ou Python)';
    return `ERR_UNKNOWN (${resp?.status || '?'})`;
  };

  const startNewChat = async () => {
    setView('onboarding');
    setUserProfile(null);
    setResults(null);
    setMessages([]);
    try {
      await fetch('http://localhost:8000/api/history', { method: 'DELETE' });
    } catch (e) { /* ignore */ }
  };

  // ─── Rendu du Flux ───────────────────────────────────────────────────

  if (view === 'onboarding') {
    return (
      <div className="onboarding-overlay">
        <div className="onboarding-card">
          <div className="onboarding-header">
            <div className="onboarding-icon"><Building2 size={32} /></div>
            <h1 className="onboarding-title">Boite tah les fous</h1>
            <p className="onboarding-subtitle">Étape 1 : Votre structure</p>
          </div>

          <form onSubmit={handleOnboardingSubmit}>
            <div className="form-group">
              <label className="form-label">SIREN ou SIRET</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input type="text" className="form-input" placeholder="Ex: 13002526500013" value={formData.siret} onChange={(e) => setFormData({ ...formData, siret: e.target.value })} required />
                <button type="button" onClick={searchSiret} disabled={isSearchingSiret} className="send-btn" style={{ borderRadius: '12px', width: 'auto', padding: '0 20px', height: '48px' }}>
                  {isSearchingSiret ? '...' : <Search size={20} />}
                </button>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Votre rôle</label>
              <select className="form-input" value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })} required>
                <option value="">Sélectionnez...</option>
                <option value="Dirigeant">Dirigeant / Fondateur</option>
                <option value="Finance">Responsable Financier</option>
                <option value="Consultant">Consultant</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label">Taille</label>
                <select className="form-input" value={formData.companySize} onChange={(e) => setFormData({ ...formData, companySize: e.target.value })} required>
                  <option value="">Sélectionnez...</option>
                  <option value="-10">TPE (-10 sal.)</option>
                  <option value="10-49">PME (10-49 sal.)</option>
                  <option value="50-249">ETI (50-249 sal.)</option>
                  <option value="250+">Grande Ent.</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Âge</label>
                <select className="form-input" value={formData.companyAge} onChange={(e) => setFormData({ ...formData, companyAge: e.target.value })} required>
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

            <button type="submit" className="submit-btn">Suivant <ArrowRight size={18} /></button>
          </form>
        </div>
      </div>
    );
  }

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
              <input type="text" className="form-input" placeholder="Ex: Modernisation de l'atelier" value={formData.projectTitle} onChange={(e) => setFormData({ ...formData, projectTitle: e.target.value })} required />
            </div>

            <div className="form-group">
              <label className="form-label">Description détaillée</label>
              <textarea className="form-input" style={{ minHeight: '120px' }} placeholder="Objectifs, investissements prévus, besoins..." value={formData.projectDescription} onChange={(e) => setFormData({ ...formData, projectDescription: e.target.value })} required />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div className="form-group">
                <label className="form-label">Budget estimé (€)</label>
                <input type="number" className="form-input" placeholder="Ex: 50000" value={formData.projectBudget} onChange={(e) => setFormData({ ...formData, projectBudget: e.target.value })} />
              </div>
              <div className="form-group">
                <label className="form-label">Domaine</label>
                <select className="form-input" value={formData.projectNature} onChange={(e) => setFormData({ ...formData, projectNature: e.target.value })} required>
                  <option value="">Sélectionnez...</option>
                  <option value="Innovation">Innovation / Numérique</option>
                  <option value="Ecologie">Ecologie / Transition</option>
                  <option value="Emploi">Emploi / Formation</option>
                  <option value="Export">Export / International</option>
                </select>
              </div>
            </div>

            <button type="submit" className="submit-btn">Lancer l'analyse <Sparkles size={18} /></button>
          </form>
        </div>
      </div>
    );
  }

  if (view === 'results' || view === 'chat') {
    return (
      <div className="app-container">
        <aside className="sidebar">
          <div className="sidebar-header">
            <div className="brand-icon">B</div>
            <div className="brand-title">Boite tah les fous</div>
          </div>
          <button className="new-chat-btn" onClick={startNewChat}><MessageSquarePlus size={20} /> Nouveau Dossier</button>

          <div className="user-profile-mini">
            <div className="up-name">{userProfile?.name}</div>
            <div className="up-status" style={{ fontWeight: 600, color: 'white', marginTop: '8px' }}>{formData.projectTitle}</div>
            <div className="up-status" style={{ fontSize: '12px' }}>Budget: {formData.projectBudget}€</div>
          </div>
        </aside>

        <main className="chat-container">
          <div className="topbar">
            <div style={{ display: 'flex', gap: '16px' }}>
              <button
                onClick={() => setView('results')}
                style={{ background: 'transparent', border: 'none', borderBottom: view === 'results' ? '2px solid var(--c-malibu)' : 'none', padding: '8px 16px', cursor: 'pointer', fontWeight: 600, color: view === 'results' ? 'var(--c-malibu)' : 'var(--text-secondary)' }}
              >
                📊 Résultats
              </button>
              <button
                onClick={() => setView('chat')}
                style={{ background: 'transparent', border: 'none', borderBottom: view === 'chat' ? '2px solid var(--c-malibu)' : 'none', padding: '8px 16px', cursor: 'pointer', fontWeight: 600, color: view === 'chat' ? 'var(--c-malibu)' : 'var(--text-secondary)' }}
              >
                💬 Expert IA
              </button>
            </div>
            <div className="topbar-status"><div className="status-dot"></div> {serverStatus.text}</div>
          </div>

          <div className="messages-area">
            {view === 'results' ? (
              isLoading ? (
                <div style={{ textAlign: 'center', marginTop: '100px' }}>
                  <div className="onboarding-icon" style={{ animation: 'bounce 1s infinite' }}><Sparkles size={48} /></div>
                  <h2 style={{ marginTop: '24px' }}>Analyse de vos aides en cours...</h2>
                  <p>Interrogation de la base de données Supabase</p>
                </div>
              ) : (
                <div style={{ animation: 'fadeUp 0.6s ease' }}>
                  <div style={{ background: 'white', padding: '40px', borderRadius: '32px', boxShadow: 'var(--shadow-md)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '32px' }}>
                      <div className="onboarding-icon" style={{ width: '48px', height: '48px', margin: 0 }}><CheckCircle2 size={24} /></div>
                      <h1 style={{ fontSize: '28px', margin: 0 }}>Subventions recommandées</h1>
                    </div>
                    <div className="results-content" style={{ fontSize: '17px', lineHeight: '1.8' }}>
                      <ReactMarkdown>{results?.answer}</ReactMarkdown>
                    </div>
                    <button className="submit-btn" style={{ marginTop: '40px', width: 'auto', padding: '16px 32px' }} onClick={() => setView('chat')}>
                      Discuter des détails avec l'IA <ArrowRight size={20} />
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
                {messages.map((msg, i) => (
                  <div key={i} className={`message-wrapper ${msg.role}`}>
                    <div className="message-bubble">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                      {msg.sources && (
                        <div className="sources-container">
                          {msg.sources.map((s, j) => <span key={j} className="source-tag"><FileText size={12} /> {s}</span>)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {isLoading && <div className="typing-indicator"><div className="dot"></div><div className="dot"></div><div className="dot"></div></div>}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          {view === 'chat' && (
            <div className="input-area">
              <div className="input-box">
                <input className="chat-input" placeholder="Posez une question sur ces aides..." value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleSend()} />
                <button className="send-btn" onClick={handleSend} disabled={!input.trim() || isLoading}><Send size={18} /></button>
              </div>
            </div>
          )}
        </main>
      </div>
    );
  }

  return null;
}
