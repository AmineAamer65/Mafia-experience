import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, CalendarClock, Check, CircleDot, ClipboardList, Eye, EyeOff, Flag, Pause, Play, Plus, QrCode, RefreshCw, RotateCcw, Shield, Users, Vote, X, Workflow } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import SiteHeader from '../components/SiteHeader.jsx';
import Panel from '../components/Panel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { createClue, createSharedEventAccess, createMission, deleteClue, generateEventGroups, getAdminOverview, getCurrentEvent, getEventGroups, getEventReveal, removeParticipant, resetEventGroupProgress, restartEventAutomation, retryFailedAutomationStep, scheduleEventAutomation, setAutomationPaused, updateClue } from '../lib/api.js';
import { supabase, isSupabaseConfigured } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const defaultStart = () => {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setSeconds(0, 0);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
};

export default function AdminDashboard() {
  const { profile } = useAuth();
  const { t, locale, formatDate } = useLanguage();
  const [event, setEvent] = useState(null);
  const [finalReveal, setFinalReveal] = useState([]);
  const [data, setData] = useState({ participants: [], clues: [], missions: [], voteCount: 0, roles: [], missionDefinitions: [], invitationCount: 0, feedbackRatings: [], contactMessages: [], automationSettings: null, automationSteps: [], eventSettings: { voting_open: false, results_published: false } });
  const [clue, setClue] = useState({ title: '', titleAr: '', content: '', contentAr: '' });
  const [gameGroups, setGameGroups] = useState([]);
  const [groupSchemaAvailable, setGroupSchemaAvailable] = useState(true);
  const [missionForm, setMissionForm] = useState({ title: '', titleAr: '', description: '', descriptionAr: '', roleId: '' });
  const [sharedAccess, setSharedAccess] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ startAt: defaultStart(), investigationMinutes: 45, clueIntervalMinutes: 10, voteMinutes: 10, postEventMinutes: 20 });
  const [recoveryStartAt, setRecoveryStartAt] = useState(defaultStart);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const current = await getCurrentEvent(); setEvent(current);
      if (current) {
        const overview = await getAdminOverview(current.id);
        setData(overview);
        const groupOverview = await getEventGroups(current.id);
        setGameGroups(groupOverview.groups);
        setGroupSchemaAvailable(groupOverview.available);
        if (overview.eventSettings?.results_published) {
          try { setFinalReveal(await getEventReveal(current.id)); } catch (revealError) { console.warn(revealError.message); setFinalReveal([]); }
        } else setFinalReveal([]);
      }
    } catch (err) { setError(t(err.message)); }
  }, [t]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    setSharedAccess(null);
    if (!event?.id) return;
    try {
      const cached = sessionStorage.getItem(`mafia-shared-access-${event.id}`);
      if (cached) setSharedAccess(JSON.parse(cached));
    } catch { /* An expired or malformed browser cache is ignored. */ }
  }, [event?.id]);
  useEffect(() => {
    if (!event?.id || !supabase) return undefined;
    const channel = supabase.channel(`admin-event-${event.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clues', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_settings', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_participants', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_automation_steps', filter: `event_id=eq.${event.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_automation_settings', filter: `event_id=eq.${event.id}` }, refresh)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [event?.id, refresh]);

  const act = async (task, successMessage) => {
    setBusy(true); setError(''); setNotice('');
    try { await task(); setNotice(t(successMessage)); await refresh(); }
    catch (err) { setError(t(err.message)); }
    finally { setBusy(false); }
  };
  const addClue = async (e) => { e.preventDefault(); await act(async () => { await createClue(event.id, clue.title, clue.content, clue.titleAr, clue.contentAr); setClue({ title: '', titleAr: '', content: '', contentAr: '' }); }, 'Indice créé.'); };
  const handleGenerateGroups = async () => {
    if (data.participants.length !== 20) { setError(t('Il faut exactement 20 participants inscrits pour générer les groupes.')); return; }
    if (gameGroups.length) { setError(t('Les groupes existent déjà pour cet événement.')); return; }
    if (!window.confirm(t('Générer cinq groupes de quatre joueurs avec une attribution aléatoire des quatre rôles officiels ?'))) return;
    await act(() => generateEventGroups(event.id), 'Les cinq groupes ont été générés.');
  };
  const addMission = async (e) => { e.preventDefault(); await act(async () => { await createMission(event.id, missionForm.title, missionForm.description, missionForm.roleId || null, missionForm.titleAr, missionForm.descriptionAr); setMissionForm({ title: '', titleAr: '', description: '', descriptionAr: '', roleId: '' }); }, 'Mission créée.'); };
  const toggleClue = (item) => act(() => updateClue(item.id, { is_published: !item.is_published, published_at: !item.is_published ? new Date().toISOString() : null }), item.is_published ? 'Indice masqué.' : 'Indice publié.');
  const handleCreateSharedAccess = async () => {
    if (sharedAccess && !window.confirm(t('Créer un nouveau QR désactivera le lien précédent. Continuer ?'))) return;
    await act(async () => { const result = await createSharedEventAccess(event.id, locale); setSharedAccess(result); try { sessionStorage.setItem(`mafia-shared-access-${event.id}`, JSON.stringify(result)); } catch { /* The QR can still be downloaded immediately. */ } }, 'QR commun créé. Télécharge-le et partage-le avec les participants.');
  };
  const buildAutomationSteps = () => {
    const start = new Date(scheduleForm.startAt);
    if (Number.isNaN(start.getTime()) || start <= new Date()) throw new Error(t('Choisis une date et une heure futures.'));
    if (data.roles.length !== 4) throw new Error(t('Les quatre rôles officiels doivent être présents dans Supabase.'));
    if (!groupSchemaAvailable || gameGroups.length !== 5 || gameGroups.some((group) => group.players.length !== 4)) {
      throw new Error(t('Génère les cinq groupes de quatre joueurs avant de programmer le démarrage du jeu.'));
    }
    const investigation = Number(scheduleForm.investigationMinutes);
    const clueGap = Number(scheduleForm.clueIntervalMinutes);
    const voteDuration = Number(scheduleForm.voteMinutes);
    const postDuration = Number(scheduleForm.postEventMinutes);
    if (investigation < 15 || clueGap < 1 || voteDuration < 3 || postDuration < 5) throw new Error(t('Vérifie les durées minimales du scénario.'));
    const untranslatedRole = data.roles.find((role) => !role.name_ar?.trim() || !role.description_ar?.trim());
    if (untranslatedRole) throw new Error(t('Ajoute le nom et la description arabes pour chaque personnage avant de programmer.'));
    const untranslatedMission = data.missionDefinitions.find((mission) => mission.is_active && (!mission.title_ar?.trim() || !mission.description_ar?.trim()));
    if (untranslatedMission) throw new Error(t('Ajoute le titre et la description arabes pour chaque mission active avant de programmer.'));
    const unpublishedClues = data.clues.filter((item) => !item.is_published);
    const untranslatedClue = unpublishedClues.find((item) => !item.title_ar?.trim() || !item.content_ar?.trim());
    if (untranslatedClue) throw new Error(t('Ajoute le titre et le contenu arabes pour chaque indice à publier avant de programmer.'));
    if (unpublishedClues.length * clueGap >= investigation) throw new Error(t('Il y a trop d’indices pour la durée de l’enquête. Augmente la durée ou réduis l’intervalle.'));
    const iso = (date) => date.toISOString();
    const steps = [{ action: 'start_event', execute_at: iso(start), payload: {} }];
    unpublishedClues.forEach((item, index) => {
      const at = new Date(start.getTime() + clueGap * (index + 1) * 60000);
      steps.push({ action: 'publish_clue', execute_at: iso(at), payload: { clue_id: item.id } });
    });
    const voteOpen = new Date(start.getTime() + investigation * 60000);
    const voteClose = new Date(voteOpen.getTime() + voteDuration * 60000);
    const resultsAt = new Date(voteClose.getTime() + 60000);
    const eventClose = new Date(resultsAt.getTime() + postDuration * 60000);
    steps.push(
      { action: 'open_voting', execute_at: iso(voteOpen), payload: {} },
      { action: 'close_voting', execute_at: iso(voteClose), payload: {} },
      { action: 'publish_results', execute_at: iso(resultsAt), payload: {} },
      { action: 'close_event', execute_at: iso(eventClose), payload: {} },
    );
    return steps;
  };

  const saveAutomation = async (e) => {
    e.preventDefault();
    try {
      const steps = buildAutomationSteps();
      await act(() => scheduleEventAutomation(event.id, 'Africa/Casablanca', steps), 'Programme enregistré. L’automatisation est active.');
    } catch (err) { setError(err.message); }
  };
  const toggleAutomationPause = async () => act(() => setAutomationPaused(event.id, !data.automationSettings?.automation_paused), 'Automatisation mise à jour.');

  const ensureAutomationPaused = async () => {
    if (data.automationSettings?.automation_enabled && !data.automationSettings.automation_paused) {
      await setAutomationPaused(event.id, true);
    }
  };

  const handleRetryFailedStep = async () => {
    if (!window.confirm(t('Réessayer la première étape en échec ? Les étapes suivantes seront décalées pour conserver l’ordre du scénario.'))) return;
    await act(async () => {
      await ensureAutomationPaused();
      await retryFailedAutomationStep(event.id);
    }, 'Étape en échec réinitialisée. Vérifie le scénario puis reprends l’automatisation.');
  };

  const handleResetGroup = async (group) => {
    if (!window.confirm(`${t('Réinitialiser les votes et les missions du groupe')} ${group.group_code} ? ${t('Les quatre participants, leurs rôles et les autres groupes seront conservés. L’automatisation sera mise en pause.')}`)) return;
    await act(async () => {
      await ensureAutomationPaused();
      await resetEventGroupProgress(event.id, group.id);
    }, 'Groupe réinitialisé. Les rôles et les autres groupes sont inchangés ; l’automatisation reste en pause.');
  };

  const handleRestartEntireGame = async (e) => {
    e.preventDefault();
    const newStart = new Date(recoveryStartAt);
    if (Number.isNaN(newStart.getTime()) || newStart <= new Date(Date.now() + 60 * 1000)) {
      setError(t('Choisis une nouvelle date de démarrage située au moins une minute dans le futur.'));
      return;
    }
    if (!window.confirm(t('Redémarrer toute la partie ? Tous les votes, les missions terminées et la publication des indices programmés seront réinitialisés. Les 20 comptes, les cinq groupes et les rôles resteront inchangés.'))) return;
    await act(async () => {
      await ensureAutomationPaused();
      await restartEventAutomation(event.id, newStart.toISOString());
      setFinalReveal([]);
    }, 'La partie a été réinitialisée. Les comptes, les groupes et les rôles sont conservés ; vérifie la nouvelle heure de démarrage.');
  };

  const eventTitle = event ? (locale === 'ar' ? (event.title_ar || event.title) : event.title) : '';
  const displayClue = (item, key) => locale === 'ar' ? (item[`${key}_ar`] || item[key]) : item[key];
  const displayStatus = (status) => t(({ draft: 'En préparation', live: 'En cours', closed: 'Clôturé', pending: 'À venir', completed: 'Exécuté', failed: 'Échec', cancelled: 'Annulé' })[status] || status);
  const scheduledSteps = data.automationSteps.filter((step) => step.status !== 'cancelled');
  // Admin content remains locked while automation is running. It becomes editable
  // only in draft mode or during an explicit emergency pause; closed events stay locked.
  const emergencyPaused = Boolean(data.automationSettings?.automation_enabled && data.automationSettings?.automation_paused);
  const configurationLocked = event?.status === 'closed' || (Boolean(data.automationSettings) && !emergencyPaused) || (!data.automationSettings && event?.status !== 'draft');
  const stepLabel = (step) => t(({ start_event: 'Démarrage automatique', publish_clue: 'Publication automatique d’un indice', open_voting: 'Ouverture automatique du vote', close_voting: 'Fermeture automatique du vote', publish_results: 'Publication automatique des résultats', close_event: 'Clôture automatique de l’événement' })[step.action_type] || step.action_type);

  if (!isSupabaseConfigured) return <ConfigNotice/>;
  return <><SiteHeader compact/><main className="dashboard-shell"><div className="dashboard-top"><div><p className="eyebrow">{t('ORGANIZER CONTROL ROOM')}</p><h1>{t('Admin')} <em>{t('Dashboard')}</em></h1><p className="muted-copy">{t('Bienvenue — pilote l’expérience depuis cet espace.')} {profile?.full_name || t('organisateur')}.</p></div><button className="button button-outline" onClick={refresh}><RefreshCw size={16}/> {t('Actualiser')}</button></div>
    {notice && <div className="alert alert-success"><Check size={16}/>{notice}</div>}{error && <div className="alert alert-error"><AlertCircle size={16}/>{error}</div>}
    {!event ? <Panel title={t('Aucun événement configuré')}><p className="muted-copy">{t('Créez un événement dans Supabase (voir README) puis actualisez cette page.')}</p></Panel> : <>
      <div className="event-banner"><div><p className="eyebrow">{t('ÉVÉNEMENT ACTUEL')}</p><h2>{eventTitle}</h2><span className={`status-pill status-${event.status}`}>{displayStatus(event.status)}</span>{event.starts_at && <p className="small-text muted-copy">{t('Date prévue')}: {formatDate(event.starts_at)}</p>}</div><div className="event-actions"><span className={`status-pill ${data.automationSettings?.automation_enabled ? (data.automationSettings.automation_paused ? 'status-pending' : 'status-live') : data.automationSettings ? 'status-completed' : 'status-draft'}`}>{data.automationSettings?.automation_enabled ? (data.automationSettings.automation_paused ? t('Automatisation en pause') : t('Automatisation active')) : data.automationSettings ? t('Automatisation terminée') : t('Automatisation non programmée')}</span></div></div>
      <div className="stats-grid"><Stat icon={<Users/>} label={t('Taux de participation')} value={`${Math.min(100, Math.round(data.participants.length / 20 * 100))}%`}/><Stat icon={<ClipboardList/>} label={t('Mission Completion')} value={data.missions.length ? `${Math.round(data.missions.filter((m) => m.status === 'completed').length / data.missions.length * 100)}%` : '—'}/><Stat icon={<Vote/>} label={t('Votes enregistrés')} value={data.voteCount}/><Stat icon={<Activity/>} label={t('Satisfaction moyenne')} value={data.feedbackRatings.length ? `${(data.feedbackRatings.reduce((a, b) => a + b, 0) / data.feedbackRatings.length).toFixed(1)}/5` : '—'}/></div>
      <Panel title={t('Gestion des groupes')} eyebrow={t('20 JOUEURS · 5 GROUPES · 4 RÔLES')}>
        <div className="event-status-card"><Users size={20}/><div><strong>{data.participants.length} / 20 {t('participants inscrits')}</strong><p>{t('Chaque groupe contient une Mafia, un Citoyen, un Docteur et un Enquêteur. Les votes sont limités au groupe du participant.')}</p></div></div>
        {!groupSchemaAvailable && <p className="alert alert-error">{t('La migration Supabase des groupes doit être appliquée avant cette fonctionnalité.')}</p>}
        <button type="button" className="button button-primary" disabled={busy || !groupSchemaAvailable || event.status !== 'draft' || data.participants.length !== 20 || gameGroups.length > 0 || data.roles.length !== 4} onClick={handleGenerateGroups}>{t('Générer les 5 groupes')}</button>
        {data.participants.length !== 20 && <p className="small-text muted-copy">{t('L’attribution des groupes devient disponible lorsque les 20 participants sont inscrits.')}</p>}
        {data.roles.length !== 4 && <p className="small-text muted-copy">{t('Les quatre rôles officiels doivent être présents dans Supabase.')}</p>}
        {gameGroups.length > 0 && <div className="item-list group-list">{gameGroups.map((group) => <div className="group-card" key={group.id}><div className="list-item"><div><strong>{group.group_code}</strong><p>{t('Groupe')} {group.group_number} · {group.players.length}/4 {t('joueurs')}</p></div><span className={`status-pill ${group.status === 'live' ? 'status-live' : group.status === 'closed' ? 'status-closed' : 'status-pending'}`}>{t(group.status)}</span></div><div className="item-list">{group.players.map((player) => <div className="list-item" key={player.profileId}><div><strong>{player.playerCode || '—'} · {player.fullName}</strong><p>{player.roleName ? (locale === 'ar' ? (player.roleNameAr || t(player.roleName)) : player.roleName) : t('Rôle non attribué')}{player.roleCode ? ` · ${player.roleCode}` : ''}</p></div></div>)}</div>{event.status === 'live' && data.automationSettings?.automation_enabled && !data.eventSettings?.results_published && <button type="button" className="button button-outline group-recovery-button" disabled={busy} onClick={() => handleResetGroup(group)}><RotateCcw size={15}/> {t('Réinitialiser ce groupe')}</button>}</div>)}</div>}
        {gameGroups.length > 0 && event.status === 'live' && <p className="small-text muted-copy">{t('La récupération d’un groupe efface uniquement ses votes et remet ses missions à zéro. Les membres, les rôles, les indices et les quatre autres groupes restent inchangés. Mettez l’automatisation en pause avant toute récupération.')}</p>}
      </Panel>

      <Panel title={t('Automatisation')} eyebrow={t('FULL AUTOMATION / SCHEDULE')}><div className="automation-intro"><Workflow size={22}/><div><strong>{t('La partie opérationnelle se déroule automatiquement.')}</strong><p className="muted-copy">{t('La configuration sera exécutée par Supabase Cron, même si ton navigateur est fermé.')}</p><p className="small-text muted-copy">{t('Vérifie les heures et le contenu avant de programmer : après activation, le scénario s’exécutera sans intervention manuelle.')}</p><p className="small-text muted-copy">{t('Le moteur vérifie le calendrier chaque minute. Le contenu est verrouillé pendant le fonctionnement ; mets l’automatisation en pause d’urgence pour ajouter un indice ou une mission, puis reprends-la après vérification.')}</p><p className="small-text muted-copy">{t('L’heure du scénario est indicative à la minute près.')}</p></div></div>
        {!data.automationSettings && event.status === 'draft' && <form className="automation-form" onSubmit={saveAutomation}>
          <label>{t('Date et heure de démarrage')}<input type="datetime-local" value={scheduleForm.startAt} onChange={(e) => setScheduleForm({ ...scheduleForm, startAt: e.target.value })} required/></label>
          <div className="automation-fields"><label>{t('Durée de l’enquête (minutes)')}<input type="number" min="15" max="240" value={scheduleForm.investigationMinutes} onChange={(e) => setScheduleForm({ ...scheduleForm, investigationMinutes: e.target.value })}/></label><label>{t('Intervalle entre les indices (minutes)')}<input type="number" min="1" max="60" value={scheduleForm.clueIntervalMinutes} onChange={(e) => setScheduleForm({ ...scheduleForm, clueIntervalMinutes: e.target.value })}/></label><label>{t('Durée du vote (minutes)')}<input type="number" min="3" max="60" value={scheduleForm.voteMinutes} onChange={(e) => setScheduleForm({ ...scheduleForm, voteMinutes: e.target.value })}/></label><label>{t('Durée après résultats (minutes)')}<input type="number" min="5" max="180" value={scheduleForm.postEventMinutes} onChange={(e) => setScheduleForm({ ...scheduleForm, postEventMinutes: e.target.value })}/></label></div>
          <p className="small-text muted-copy">{t('Choisis une date future et configure le rythme de l’enquête. Les indices non publiés seront répartis automatiquement avant le vote.')}</p>
          <p className="small-text muted-copy">{t('Indices non publiés')} : {data.clues.filter((item) => !item.is_published).length} · {t('Fuseau horaire')}: Africa/Casablanca</p>
          <button className="button button-primary" disabled={busy || event.status !== 'draft'}><CalendarClock size={16}/> {t('Programmer toute l’expérience')}</button>
        </form>}
        {data.automationSettings?.automation_enabled && <div className="automation-controls"><div><span className={`status-pill ${data.automationSettings.automation_paused ? 'status-pending' : 'status-live'}`}>{data.automationSettings.automation_paused ? t('Automatisation en pause') : t('Automatisation active')}</span><p className="small-text muted-copy">{t('Pause d’urgence')} : suspend les prochaines étapes sans supprimer le calendrier.</p></div><button className="button button-outline" disabled={busy || event.status === 'closed'} onClick={toggleAutomationPause}>{data.automationSettings.automation_paused ? <Play size={15}/> : <Pause size={15}/>} {data.automationSettings.automation_paused ? t('Reprendre l’automatisation') : t('Pause d’urgence')}</button></div>}
        {data.automationSettings && <div className="automation-steps"><h3>{t('Progression du scénario')}</h3>{scheduledSteps.map((step) => <div className="automation-step" key={step.id}><div><strong>{stepLabel(step)}</strong>{step.action_type === 'publish_clue' && <small>{(() => { const item = data.clues.find((clueItem) => clueItem.id === step.payload?.clue_id); return item ? (locale === 'ar' ? (item.title_ar || item.title) : item.title) : ''; })()}</small>}<small>{formatDate(step.execute_at)}</small>{step.last_error && <small className="state-error">{step.last_error}</small>}</div><span className={`status-pill status-${step.status === 'completed' ? 'completed' : step.status === 'failed' ? 'closed' : step.status === 'pending' ? 'pending' : 'draft'}`}>{displayStatus(step.status)}</span></div>)}{!scheduledSteps.length && <p className="empty-state">{t('Aucune étape programmée.')}</p>}</div>}
      </Panel>

      <Panel title={t('Centre de récupération')} eyebrow={t('SAFE RECOVERY / ADMIN')}>
        <div className="recovery-intro"><Shield size={20}/><p>{t('Utilise ces commandes seulement après une panne ou une erreur de scénario. Toutes les opérations sont journalisées et les comptes participants ne sont jamais supprimés.')}</p></div>
        {!data.automationSettings ? <div className="event-status-card"><AlertCircle size={20}/><div><strong>{t('Récupération disponible après programmation')}</strong><p>{t('Programme d’abord le calendrier automatique. Les commandes de reprise et de redémarrage apparaîtront dès que le plan sera enregistré.')}</p></div></div> : <>
          {data.automationSteps.some((step) => step.status === 'failed') && <div className="recovery-action"><div><strong>{t('Une étape automatique est en échec')}</strong><p className="small-text muted-copy">{t('La première étape en échec bloque les suivantes. Mets le scénario en pause, puis réessaie cette étape. Les prochaines heures seront décalées pour préserver l’ordre.')}</p></div><button type="button" className="button button-outline" disabled={busy || !data.automationSettings?.automation_enabled} onClick={handleRetryFailedStep}><RotateCcw size={15}/> {t('Réessayer l’étape en échec')}</button></div>}
          <form className="recovery-restart-form" onSubmit={handleRestartEntireGame}>
            <div><strong>{t('Redémarrer toute la partie')}</strong><p className="small-text muted-copy">{t('Réinitialise les votes, la progression des missions et la publication des indices programmés, puis redémarre le calendrier. Les 20 comptes, les cinq groupes et les quatre rôles de chaque groupe sont conservés.')}</p></div>
            <label>{t('Nouvelle date et heure de démarrage')}<input type="datetime-local" value={recoveryStartAt} onChange={(e) => setRecoveryStartAt(e.target.value)} required/></label>
            <button type="submit" className="button button-primary" disabled={busy}><RotateCcw size={16}/> {t('Confirmer le redémarrage complet')}</button>
          </form>
          <p className="small-text muted-copy">{t('Pour un incident isolé, utilise plutôt « Réinitialiser ce groupe » dans la carte du groupe concerné. Le redémarrage complet est une opération globale.')}</p>
        </>}
      </Panel>

      <div className="dashboard-grid">
        <Panel title={t('Gestion des indices')} eyebrow={t('CLUES / CONTENT')}><form className="form-stack compact-form" onSubmit={addClue}><label>{t('Titre')}<input disabled={configurationLocked} dir="ltr" lang="fr" value={clue.title} onChange={(e) => setClue({ ...clue, title: e.target.value })} required placeholder={t('Ex. Une lettre anonyme')}/></label><label>{t('Titre (arabe)')}<input disabled={configurationLocked} dir="rtl" lang="ar" value={clue.titleAr} onChange={(e) => setClue({ ...clue, titleAr: e.target.value })} required placeholder="مثال: رسالة مجهولة"/></label><label>{t('Contenu')}<textarea disabled={configurationLocked} dir="ltr" lang="fr" value={clue.content} onChange={(e) => setClue({ ...clue, content: e.target.value })} rows="3" required placeholder={t('Contenu de l’indice…')}/></label><label>{t('Contenu (arabe)')}<textarea disabled={configurationLocked} dir="rtl" lang="ar" rows="3" value={clue.contentAr} onChange={(e) => setClue({ ...clue, contentAr: e.target.value })} required placeholder="محتوى الدليل…"/></label><button className="button button-primary" disabled={busy || configurationLocked}><Plus size={16}/> {t('Ajouter un indice')}</button></form>{configurationLocked && <p className="small-text muted-copy">{t('La configuration est verrouillée pendant le scénario. Utilise uniquement la pause d’urgence si nécessaire.')}</p>}{!configurationLocked && emergencyPaused && <p className="small-text muted-copy">{t('Mode pause : tu peux ajouter ou modifier le contenu. Les nouveaux indices restent en brouillon ; publie-les manuellement avant de reprendre l’automatisation.')}</p>}<div className="item-list">{data.clues.map((item) => <div className="list-item" key={item.id}><div><strong>{displayClue(item, 'title')}</strong><p>{displayClue(item, 'content')}</p><span className={`status-pill ${item.is_published ? 'status-live' : 'status-draft'}`}>{t(item.is_published ? 'Publié' : 'Brouillon')}</span></div><div className="row-actions"><button className="icon-button" disabled={configurationLocked} onClick={() => toggleClue(item)} title={t(item.is_published ? 'Masquer' : 'Publier')}>{item.is_published ? <EyeOff size={16}/> : <Eye size={16}/>}</button><button className="icon-button danger-icon" disabled={configurationLocked} onClick={() => act(() => deleteClue(item.id), 'Indice supprimé.')} title={t('Supprimer')}><X size={16}/></button></div></div>)}{!data.clues.length && <p className="empty-state">{t('Aucun indice pour le moment.')}</p>}</div></Panel>
        <div className="stack-panels"><Panel title={t('Configuration du jeu')} eyebrow={t('4 RÔLES OFFICIELS')}><div className="role-tags">{['Mafia', 'Citoyen', 'Docteur', 'Enquêteur'].map((roleName) => { const role = data.roles.find((item) => item.name === roleName); return <span className="role-tag" key={roleName}>{role ? (locale === 'ar' ? (role.name_ar || t(role.name)) : role.name) : t(roleName)}</span>; })}</div><p className="small-text muted-copy">{t('Les quatre rôles sont définis par le système. Les anciens rôles restent conservés dans la base pour préserver l’historique, mais ne sont plus proposés pour les nouvelles parties.')}</p><div className="mission-definition-list">{data.missionDefinitions.map((m) => <div key={m.id}><strong>{displayClue(m, 'title')}</strong><small>{locale === 'ar' ? (m.roles?.name_ar || t(m.roles?.name || 'Tous les rôles')) : (m.roles?.name || t('Tous les rôles'))}</small></div>)}{!data.missionDefinitions.length && <small className="muted-copy">{t('Aucune mission configurée.')}</small>}</div><form className="form-stack compact-form mission-setup" onSubmit={addMission}><label>{t('Nom de la mission')}<input disabled={configurationLocked} dir="ltr" lang="fr" value={missionForm.title} onChange={(e) => setMissionForm({ ...missionForm, title: e.target.value })} required placeholder={t('Ex. Retrouver le dossier')}/></label><label>{t('Nom de la mission (arabe)')}<input disabled={configurationLocked} dir="rtl" lang="ar" value={missionForm.titleAr} onChange={(e) => setMissionForm({ ...missionForm, titleAr: e.target.value })} required placeholder="مثال: العثور على الملف"/></label><label>{t('Description')}<textarea disabled={configurationLocked} rows="2" dir="ltr" lang="fr" value={missionForm.description} onChange={(e) => setMissionForm({ ...missionForm, description: e.target.value })} required placeholder={t('Objectif secret…')}/></label><label>{t('Description (arabe)')}<textarea disabled={configurationLocked} dir="rtl" lang="ar" rows="2" value={missionForm.descriptionAr} onChange={(e) => setMissionForm({ ...missionForm, descriptionAr: e.target.value })} required placeholder="الهدف السري…"/></label><label>{t('Attribuer à')}<select disabled={configurationLocked} value={missionForm.roleId} onChange={(e) => setMissionForm({ ...missionForm, roleId: e.target.value })}><option value="">{t('Tous les rôles')}</option>{data.roles.map((role) => <option value={role.id} key={role.id}>{locale === 'ar' ? (role.name_ar || t(role.name)) : role.name}</option>)}</select></label><button className="button button-primary" disabled={busy || configurationLocked}>{t('Créer la mission')}</button></form>{configurationLocked && <p className="small-text muted-copy">{t('La configuration est verrouillée pendant le scénario. Utilise uniquement la pause d’urgence si nécessaire.')}</p>}{!configurationLocked && emergencyPaused && <p className="small-text muted-copy">{t('Mode pause : tu peux ajouter ou modifier les missions. Les nouvelles missions sont attribuées automatiquement aux joueurs qui possèdent le rôle sélectionné.')}</p>}<p className="small-text muted-copy">{t('Les missions actives sont attribuées automatiquement lors de la validation du QR Code. Les nouvelles missions sont également ajoutées aux participants qui possèdent déjà le rôle concerné.')}</p></Panel>
          <Panel title={t('Participants')} eyebrow={t('REGISTERED PLAYERS')}><div className="item-list">{data.participants.map((item) => <div className="list-item" key={item.profile_id}><div><strong>{item.profiles?.full_name || t('Participant')}</strong><p>{t(item.status)}</p></div><div className="row-actions"><CircleDot size={16} className="muted-icon"/><button className="icon-button danger-icon" title={gameGroups.length ? t('Les groupes sont déjà générés. Les inscriptions et la composition sont verrouillées.') : t('Retirer de l’événement')} disabled={busy || gameGroups.length > 0} onClick={() => act(() => removeParticipant(event.id, item.profile_id), 'Participant retiré de l’événement.')}><X size={15}/></button></div></div>)}{!data.participants.length && <p className="empty-state">{t('Aucun participant inscrit.')}</p>}</div></Panel>
          <Panel title={t('État du vote')} eyebrow={t('AUTOMATIC VOTING')}><div className="event-status-card"><Vote size={20}/><div><strong>{data.automationSteps.some((step) => step.action_type === 'open_voting' && step.status === 'completed') && !data.automationSteps.some((step) => step.action_type === 'close_voting' && step.status === 'completed') ? t('Vote ouvert') : t('Vote programmé')}</strong><p>{t('L’ouverture et la fermeture du vote sont exécutées automatiquement selon le calendrier.')}</p></div></div></Panel>{data.eventSettings?.results_published && <Panel title={t('Révélation finale')} eyebrow={t('FINAL REVEAL')}><div className="results-list">{finalReveal.map((row) => <div key={row.profile_id} className={row.is_mafia ? 'final-reveal-mafia' : ''}><span>{row.full_name} — {locale === 'ar' ? (row.role_name_ar || row.role_name || t('Identité non attribuée')) : (row.role_name || t('Identité non attribuée'))}{row.is_mafia ? ` · ${t('Mafia')}` : ''}</span><b>{row.vote_count} {t('vote(s)')}</b></div>)}</div>{!finalReveal.length && <p className="empty-state">{t('Aucun résultat disponible.')}</p>}</Panel>}
        </div>
      </div>
      <div className="dashboard-grid bottom-grid"><Panel title={t('QR Code commun')} eyebrow={t('INSCRIPTION OUVERTE')}>
        <div className="event-status-card"><Users size={20}/><div><strong>{data.participants.length} / 20 {t('participants inscrits')}</strong><p>{t('Un seul QR Code pour tout le monde. Chaque personne crée son compte ; le rôle définitif est attribué après la génération des cinq groupes.')}</p></div></div>
        <button type="button" className="button button-primary" disabled={busy || !event || event.status === 'closed' || gameGroups.length > 0 || data.roles.length !== 4 || data.participants.length >= 20} onClick={handleCreateSharedAccess}><QrCode size={16}/> {sharedAccess ? t('Régénérer le QR commun') : t('Créer le QR commun')}</button>
        <p className="muted-copy small-text">{t('Le QR est partageable et peut être utilisé par 20 comptes différents au maximum. Aucun e-mail à saisir dans le Dashboard. Chaque participant indique son propre nom, son e-mail et son mot de passe lors de la création du compte. Un rôle provisoire est attribué à l’inscription, puis les rôles définitifs sont distribués par groupe lorsque les 20 participants sont inscrits. Le QR expire après 30 jours ou lorsque l’événement est clôturé.')}</p>
        {sharedAccess && <div className="qr-result shared-access-result"><QRCodeSVG id="shared-event-access-qr" value={sharedAccess.joinUrl} size={190} level="H" includeMargin/><div><strong>{t('QR commun — jusqu’à 20 participants')}</strong><small className="muted-copy">{t('Valable jusqu’au')} {formatDate(sharedAccess.expiresAt)}</small><input readOnly value={sharedAccess.joinUrl}/><button type="button" className="button button-outline" onClick={() => navigator.clipboard.writeText(sharedAccess.joinUrl)}>{t('Copier le lien')}</button><button type="button" className="button button-outline" onClick={() => downloadSharedAccessQr()}>{t('Télécharger le QR (PNG)')}</button><button type="button" className="button button-outline" onClick={() => shareSharedAccessQr()}>{t('Partager l’image QR')}</button><button type="button" className="button button-outline" onClick={() => shareSharedAccessOnWhatsApp(sharedAccess.joinUrl)}>{t('Partager le lien sur WhatsApp')}</button><a className="text-link" href={sharedAccess.joinUrl} target="_blank" rel="noreferrer">{t('Tester le QR commun')}</a></div></div>}
        {window.location.hostname === 'localhost' && <p className="alert alert-error">{t('Pour scanner ce QR avec un téléphone, ouvre le Dashboard depuis le domaine Vercel. Une adresse localhost ne fonctionne pas sur un autre appareil.')}</p>}
        {data.roles.length !== 4 && <p className="small-text muted-copy">{t('Les quatre rôles officiels doivent être présents dans Supabase.')}</p>}
        {data.participants.length >= 20 && <p className="alert alert-error">{t('Les 20 places sont complètes.')}</p>}
      </Panel>
        <Panel title={t('État de l’événement')} eyebrow={t('EVENT STATUS')}><div className="event-status-card"><Activity size={20}/><div><strong>{displayStatus(event.status)}</strong><p>{t('La publication des indices et les votes sont pilotés par le calendrier automatique.')}</p></div></div><p className="small-text muted-copy">{t('Le système fonctionne sur le serveur Supabase, même lorsque le tableau de bord est fermé.')}</p></Panel>
        <Panel title={t('Messages reçus')} eyebrow={t('CONTACT INBOX')}><div className="item-list">{data.contactMessages.map((message) => <div className="list-item" key={message.id}><div><strong>{message.full_name}</strong><p>{message.email}</p><p>{message.message}</p></div><span className="status-pill status-draft">{t(message.status)}</span></div>)}{!data.contactMessages.length && <p className="empty-state">{t('Aucun message reçu.')}</p>}</div></Panel></div>
    </>}
  </main></>;
}

function Stat({ icon, label, value }) { return <div className="stat-card"><span className="stat-icon">{icon}</span><span className="stat-value">{value}</span><span className="stat-label">{label}</span></div>; }
function ConfigNotice() { const { t } = useLanguage(); return <main className="simple-state"><div className="simple-state-card"><Shield size={38}/><h1>{t('Configuration requise')}</h1><p>{t('Ajoutez les clés Supabase dans votre fichier .env.local, puis redémarrez le serveur.')}</p></div></main>; }

async function createSharedAccessQrPng() {
  const svg = document.getElementById('shared-event-access-qr');
  if (!svg) throw new Error('Le QR Code est introuvable.');

  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', '760');
  clone.setAttribute('height', '760');
  const svgBlob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('Impossible de préparer l’image du QR Code.'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 760;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Le navigateur ne peut pas créer l’image PNG.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('La création du fichier PNG a échoué.');
    return pngBlob;
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(svgUrl), 60000);
  }
}

function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Keep the object URL alive long enough for Safari/iOS to begin the download.
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
}

async function downloadSharedAccessQr() {
  try {
    const pngBlob = await createSharedAccessQrPng();
    downloadBlob(pngBlob, 'mafia-experience-qr-commun.png');
  } catch (error) {
    window.alert(error.message || 'Le téléchargement du QR Code a échoué.');
  }
}

async function shareSharedAccessQr() {
  try {
    const pngBlob = await createSharedAccessQrPng();
    const file = new File([pngBlob], 'mafia-experience-qr-commun.png', { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Mafia Experience — QR Code commun' });
      return;
    }
    downloadBlob(pngBlob, 'mafia-experience-qr-commun.png');
  } catch (error) {
    if (error?.name === 'AbortError') return;
    window.alert(error.message || 'Le partage de l’image QR a échoué.');
  }
}

function shareSharedAccessOnWhatsApp(joinUrl) {
  const message = `Rejoins Mafia Experience — Tcheezebox Live 2030 : ${joinUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
  window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
}
