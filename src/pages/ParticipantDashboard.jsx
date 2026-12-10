import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Fingerprint, Flag, LockKeyhole, RefreshCw, Vote } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import Panel from '../components/Panel.jsx';
import ParticipantPhotobooth from '../components/ParticipantPhotobooth.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { castVote, getParticipantCurrentEvent, getEventParticipants, getMemoryUrl, getParticipantData, getEventReveal, submitFeedback, updateMissionStatus } from '../lib/api.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function ParticipantDashboard() {
  const { user, profile } = useAuth();
  const { t, locale } = useLanguage();
  const [event, setEvent] = useState(null);
  const [data, setData] = useState({ role: null, missions: [], clues: [], memories: [], settings: {}, notifications: [], feedback: null });
  const [participants, setParticipants] = useState([]);
  const [selectedTarget, setSelectedTarget] = useState('');
  const [rating, setRating] = useState('5');
  const [feedbackComment, setFeedbackComment] = useState('');
  const [memoryUrls, setMemoryUrls] = useState({});
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const current = await getParticipantCurrentEvent(user.id); setEvent(current);
      if (!current) return;
      const participantData = await getParticipantData(current.id, user.id); setData(participantData);
      // Group-scoped voting is available only after the five groups are generated.
      const players = participantData.group?.groupCode
        ? await getEventParticipants(current.id)
        : [];
      setParticipants(players.filter((p) => p.profile_id !== user.id));
      const urls = {};
      await Promise.all((participantData.memories || []).map(async (memory) => { try { urls[memory.id] = await getMemoryUrl(memory.storage_path); } catch (e) { console.warn(e.message); } }));
      setMemoryUrls(urls);
      if (participantData.settings?.results_published) { try { setResults(await getEventReveal(current.id)); } catch (e) { console.warn(e.message); } } else { setResults([]); }
      if (participantData.feedback) { setRating(String(participantData.feedback.rating)); setFeedbackComment(participantData.feedback.comment || ''); }
    } catch (err) { setError(t(err.message)); }
  }, [user.id, locale]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!event?.id || !supabase) return undefined;
    const channel = supabase.channel(`participant-event-${event.id}-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clues', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_participants', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_settings', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participant_roles', filter: `participant_id=eq.${user.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participant_missions', filter: `participant_id=eq.${user.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${user.id}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [event?.id, user.id, refresh]);

  const act = async (task, message) => { setBusy(true); setError(''); setNotice(''); try { await task(); setNotice(t(message)); await refresh(); } catch (err) { setError(t(err.message)); } finally { setBusy(false); } };
  const roleName = data.role ? (locale === 'ar' ? (data.role.name_ar || t(data.role.name)) : data.role.name) : t('Identité non attribuée');
  const roleDescription = data.role
    ? (locale === 'ar' ? (data.role.description_ar || data.role.description) : data.role.description)
    : data.groupAssignmentPending
      ? t('Ton rôle définitif sera révélé après la création des cinq groupes.')
      : t('Ton personnage sera révélé après validation de ton invitation.');
  const eventTitle = event ? (locale === 'ar' ? (event.title_ar || event.title) : event.title) : '';

  if (!isSupabaseConfigured) return <main className="simple-state"><div className="simple-state-card"><LockKeyhole size={38}/><h1>{t('Configuration requise')}</h1><p>{t('Configurez Supabase pour utiliser l’espace participant.')}</p></div></main>;

  return <><SiteHeader compact/><main className="dashboard-shell">
    <div className="dashboard-top"><div><p className="eyebrow">{t('YOUR PRIVATE INVESTIGATION')}</p><h1>{t('Mon espace')} <em>{t('secret')}</em></h1><p className="muted-copy">{t('Bienvenue')} {profile?.full_name || t('participant')}. {t('Chaque détail peut compter.')}</p>{eventTitle && <p className="small-text muted-copy">{eventTitle}</p>}</div><button className="button button-outline" onClick={refresh}><RefreshCw size={16}/> {t('Actualiser')}</button></div>
    {notice && <div className="alert alert-success"><CheckCircle2 size={16}/>{notice}</div>}{error && <div className="alert alert-error"><AlertCircle size={16}/>{error}</div>}
    {!event ? <Panel title={t('Aucun événement disponible')}><p className="muted-copy">{t('Tu n’as pas encore d’événement associé à ton compte. Vérifie ton invitation.')}</p></Panel> : <>
      <section className="identity-card"><div className="identity-symbol"><Fingerprint size={44}/></div><div><p className="eyebrow">{t('YOUR SECRET IDENTITY')}</p><h2>{roleName}</h2><p>{roleDescription}</p>{data.role?.role_code && <p className="small-text group-identity">{t('Role ID')}: <strong>{data.role.role_code}</strong></p>}{data.group?.groupCode && <p className="small-text group-identity">{t('Groupe')}: <strong>{data.group.groupCode}</strong> · {t('Player ID')}: <strong>{data.group.playerCode}</strong></p>}</div><span className="classified-stamp">{t('CONFIDENTIEL')}</span></section>
      <div className="stats-grid participant-stats"><Stat label={t('Mes missions')} value={data.missions.length} icon={<Flag/>}/><Stat label={t('Missions terminées')} value={data.missions.filter((m) => m.status === 'completed').length} icon={<CheckCircle2/>}/><Stat label={t('Indices disponibles')} value={data.clues.length} icon={<LockKeyhole/>}/></div>
      <div className="dashboard-grid">
        <Panel title={t('Mes missions')} eyebrow={t('SECRET OBJECTIVES')}><div className="item-list">{data.missions.map((item) => { const mission = item.missions || {}; return <div className="mission-card" key={item.id}><div className="mission-top"><strong>{locale === 'ar' ? (mission.title_ar || mission.title) : mission.title}</strong><span className={`status-pill status-${item.status}`}>{t(item.status === 'completed' ? 'Terminée' : item.status === 'in_progress' ? 'En cours' : 'En attente')}</span></div><p>{locale === 'ar' ? (mission.description_ar || mission.description) : mission.description}</p><div className="mission-actions"><button className="button button-small button-outline" disabled={busy || item.status === 'completed'} onClick={() => act(() => updateMissionStatus(item.id, 'in_progress'), 'Mission démarrée.')}>{t('Démarrer')}</button><button className="button button-small button-primary" disabled={busy || item.status === 'completed'} onClick={() => act(() => updateMissionStatus(item.id, 'completed'), 'Mission terminée.')}>{t('Terminer')}</button></div></div>; })}{!data.missions.length && <p className="empty-state">{t('Aucune mission attribuée pour le moment.')}</p>}</div></Panel>
        <Panel title={t('Indices de l’enquête')} eyebrow={t('DISCOVER THE EVIDENCE')}><div className="item-list">{data.clues.map((item, i) => <article className="clue-card" key={item.id}><span className="clue-index">{t('EVIDENCE')} #{String(i + 1).padStart(2, '0')}</span><h3>{locale === 'ar' ? (item.title_ar || item.title) : item.title}</h3><p>{locale === 'ar' ? (item.content_ar || item.content) : item.content}</p></article>)}{!data.clues.length && <p className="empty-state">{t('Les nouveaux indices apparaîtront ici lorsqu’ils seront publiés.')}</p>}</div></Panel>
      </div>
      <div className="dashboard-grid bottom-grid">
        <Panel title={t('Notifications')} eyebrow={t('LIVE UPDATES')}><div className="item-list">{data.notifications.map((n) => <div className="list-item" key={n.id}><div><strong>{locale === 'ar' ? (n.title_ar || t(n.title)) : n.title}</strong><p>{locale === 'ar' ? (n.body_ar || t(n.body)) : n.body}</p></div><Clock3 size={15} className="muted-icon"/></div>)}{!data.notifications.length && <p className="empty-state">{t('Tu recevras ici les mises à jour de l’enquête.')}</p>}</div></Panel>
        <Panel title={t('Vote de l’enquête')} eyebrow={t('MAKE YOUR DECISION')}><p className="muted-copy">{data.settings?.voting_open ? t('Le vote est ouvert. Choisis le participant que tu souhaites désigner.') : t('Le vote n’est pas encore ouvert. Il s’ouvrira automatiquement selon le programme.')}</p><div className="vote-form"><select value={selectedTarget} onChange={(e) => setSelectedTarget(e.target.value)} disabled={!data.settings?.voting_open}><option value="">{t('Choisir un participant…')}</option>{participants.map((p) => <option key={p.profile_id} value={p.profile_id}>{p.full_name || t('Participant')}</option>)}</select><button className="button button-primary" disabled={busy || !data.settings?.voting_open || !selectedTarget} onClick={() => act(() => castVote(event.id, selectedTarget), 'Vote enregistré.')}><Vote size={16}/> {t('Voter')}</button></div>{data.settings?.results_published && <><div className="alert alert-success">{t('Les résultats finaux sont publiés.')}</div><div className="results-list">{results.map((r) => <div key={r.profile_id} className={r.is_mafia ? 'final-reveal-mafia' : ''}><span>{r.full_name} — {locale === 'ar' ? (r.role_name_ar || r.role_name || t('Identité non attribuée')) : (r.role_name || t('Identité non attribuée'))}{r.is_mafia ? ` · ${t('Mafia')}` : ''}</span><b>{r.vote_count} {t('vote(s)')}</b></div>)}</div></>}</Panel>
        <ParticipantPhotobooth eventId={event.id} userId={user.id} roleName={roleName} roleCode={data.role?.role_code} groupCode={data.group?.groupCode} playerCode={data.group?.playerCode} memories={data.memories} memoryUrls={memoryUrls} onUploaded={refresh}/>
      </div>
      {(event.status === 'closed' || data.settings?.results_published) && <Panel title={t('Ton retour sur l’expérience')} eyebrow={t('POST-EVENT FEEDBACK')}><p className="muted-copy">{t('Ton avis aide l’équipe à améliorer les prochaines éditions.')}</p>{data.feedback ? <div className="alert alert-success"><CheckCircle2 size={16}/>{t('Merci pour ton évaluation :')} {data.feedback.rating}/5.</div> : <form className="form-stack compact-form feedback-form" onSubmit={(e) => { e.preventDefault(); act(() => submitFeedback(event.id, user.id, Number(rating), feedbackComment), 'Merci pour ton retour.'); }}><label>{t('Note globale')}<select value={rating} onChange={(e) => setRating(e.target.value)}><option value="5">5 — {t('Excellent')}</option><option value="4">4 — {t('Très bien')}</option><option value="3">3 — {t('Bien')}</option><option value="2">2 — {t('À améliorer')}</option><option value="1">1 — {t('Insuffisant')}</option></select></label><label>{t('Commentaire')}<textarea rows="3" value={feedbackComment} onChange={(e) => setFeedbackComment(e.target.value)} placeholder={t('Ce que tu as aimé ou ce qui pourrait être amélioré…')}/></label><button className="button button-primary" disabled={busy}>{t('Envoyer mon avis')}</button></form>}</Panel>}
    </>}
  </main></>;
}
function Stat({ icon, label, value }) { return <div className="stat-card"><span className="stat-icon">{icon}</span><span className="stat-value">{value}</span><span className="stat-label">{label}</span></div>; }
