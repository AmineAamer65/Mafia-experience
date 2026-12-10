import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Download,
  ImagePlus,
  RefreshCw,
  Shield,
  SwitchCamera,
  Users,
  X,
} from 'lucide-react';
import Panel from './Panel.jsx';
import { uploadMemory } from '../lib/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const ROLE_FILTERS = {
  'ROLE-MAFIA': {
    label: 'Mafia — Rouge cinématique',
    liveFilter: 'contrast(1.2) saturate(.78) brightness(.84) sepia(.12)',
    canvasFilter: 'contrast(1.2) saturate(.78) brightness(.84) sepia(.12)',
    tint: 'rgba(125, 12, 34, .20)',
    accent: '#e0445c',
  },
  'ROLE-CITIZEN': {
    label: 'Citoyen — Lumière naturelle',
    liveFilter: 'contrast(1.04) saturate(1.12) brightness(1.04)',
    canvasFilter: 'contrast(1.04) saturate(1.12) brightness(1.04)',
    tint: 'rgba(205, 166, 112, .09)',
    accent: '#d6b47e',
  },
  'ROLE-DOCTOR': {
    label: 'Docteur — Aura claire',
    liveFilter: 'contrast(1.04) saturate(.82) brightness(1.1) hue-rotate(13deg)',
    canvasFilter: 'contrast(1.04) saturate(.82) brightness(1.1) hue-rotate(13deg)',
    tint: 'rgba(102, 175, 139, .16)',
    accent: '#83c7a6',
  },
  'ROLE-INVESTIGATOR': {
    label: 'Enquêteur — Bleu détective',
    liveFilter: 'grayscale(.22) contrast(1.18) saturate(.9) hue-rotate(166deg) brightness(.94)',
    canvasFilter: 'grayscale(.22) contrast(1.18) saturate(.9) hue-rotate(166deg) brightness(.94)',
    tint: 'rgba(34, 83, 125, .20)',
    accent: '#78a9d4',
  },
};

function normaliseRoleName(value = '') {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function resolveRoleFilter(roleCode, roleName) {
  if (roleCode && ROLE_FILTERS[roleCode]) return ROLE_FILTERS[roleCode];
  const name = normaliseRoleName(roleName);
  if (name.includes('mafia')) return ROLE_FILTERS['ROLE-MAFIA'];
  if (name.includes('citoyen')) return ROLE_FILTERS['ROLE-CITIZEN'];
  if (name.includes('docteur') || name.includes('doctor')) return ROLE_FILTERS['ROLE-DOCTOR'];
  if (name.includes('enqueteur') || name.includes('investigator')) return ROLE_FILTERS['ROLE-INVESTIGATOR'];
  return null;
}

function canvasToJpeg(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Impossible de créer la photo. Réessaie.'));
        return;
      }
      resolve(new File([blob], filename, { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  });
}

async function loadImageFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = url;
    if (typeof image.decode === 'function') {
      await image.decode();
    } else {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Impossible de lire cette image.'));
      });
    }
    return { image, url };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function drawMafiaFrame(source, sourceWidth, sourceHeight, { mode, roleName, roleFilter, groupCode, playerCode, locale }) {
  const maxDimension = 1800;
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Impossible de créer la photo. Réessaie.');

  ctx.filter = mode === 'role' ? (roleFilter?.canvasFilter || 'none') : 'none';
  ctx.drawImage(source, 0, 0, width, height);
  ctx.filter = 'none';

  if (mode === 'role' && roleFilter?.tint) {
    ctx.fillStyle = roleFilter.tint;
    ctx.fillRect(0, 0, width, height);
  } else if (mode === 'group') {
    ctx.fillStyle = 'rgba(79, 13, 28, .10)';
    ctx.fillRect(0, 0, width, height);
  }

  const margin = Math.max(18, Math.round(width * 0.035));
  const bandHeight = Math.max(132, Math.round(height * 0.22));
  const topGradient = ctx.createLinearGradient(0, 0, 0, bandHeight);
  topGradient.addColorStop(0, 'rgba(4,5,8,.86)');
  topGradient.addColorStop(1, 'rgba(4,5,8,0)');
  ctx.fillStyle = topGradient;
  ctx.fillRect(0, 0, width, bandHeight);

  const bottomGradient = ctx.createLinearGradient(0, height - bandHeight * 1.45, 0, height);
  bottomGradient.addColorStop(0, 'rgba(4,5,8,0)');
  bottomGradient.addColorStop(1, 'rgba(4,5,8,.92)');
  ctx.fillStyle = bottomGradient;
  ctx.fillRect(0, height - bandHeight * 1.45, width, bandHeight * 1.45);

  ctx.strokeStyle = mode === 'role' ? (roleFilter?.accent || '#d43b50') : '#d43b50';
  ctx.lineWidth = Math.max(3, Math.round(width * 0.004));
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2);
  ctx.strokeStyle = 'rgba(230,183,120,.94)';
  ctx.lineWidth = Math.max(1, Math.round(width * 0.0015));
  ctx.strokeRect(margin + 9, margin + 9, width - (margin + 9) * 2, height - (margin + 9) * 2);

  const left = margin + Math.max(18, Math.round(width * 0.035));
  const top = margin + Math.max(42, Math.round(height * 0.06));
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  ctx.fillStyle = '#f6e8d2';
  ctx.font = `700 ${Math.max(18, Math.round(width * 0.034))}px Arial, sans-serif`;
  ctx.fillText('MAFIA EXPERIENCE', left, top);
  ctx.fillStyle = '#ef8792';
  ctx.font = `700 ${Math.max(11, Math.round(width * 0.017))}px Arial, sans-serif`;
  ctx.fillText('TCHEEZEBOX LIVE 2030', left, top + Math.max(24, Math.round(height * 0.038)));

  const dateText = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : 'fr-FR', {
    dateStyle: 'medium',
    timeZone: 'Africa/Casablanca',
  }).format(new Date());
  const footerY = height - margin - Math.max(45, Math.round(height * 0.07));
  const footerTitle = mode === 'group'
    ? (groupCode ? `${groupCode} — UNE ÉQUIPE. DES SECRETS.` : 'UNE ÉQUIPE. DES SECRETS.')
    : roleName;
  ctx.textAlign = locale === 'ar' ? 'right' : 'left';
  ctx.direction = locale === 'ar' ? 'rtl' : 'ltr';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(24, Math.round(width * 0.05))}px Arial, sans-serif`;
  ctx.fillText(footerTitle || 'IDENTITÉ SECRÈTE', locale === 'ar' ? width - left : left, footerY);
  ctx.fillStyle = '#e6b778';
  ctx.font = `600 ${Math.max(11, Math.round(width * 0.018))}px Arial, sans-serif`;
  const footerLine = mode === 'group'
    ? `ONE NIGHT · FOUR ROLES · ONE STORY${dateText ? ` · ${dateText}` : ''}`
    : `VOTRE RÔLE. VOTRE SECRET.${playerCode ? ` · ${playerCode}` : ''}`;
  ctx.fillText(footerLine, locale === 'ar' ? width - left : left, footerY + Math.max(24, Math.round(height * 0.036)));
  return canvas;
}

export default function ParticipantPhotobooth({
  eventId,
  userId,
  roleName,
  roleCode,
  groupCode,
  playerCode,
  memories = [],
  memoryUrls = {},
  onUploaded,
}) {
  const { t, locale } = useLanguage();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const previewUrlRef = useRef('');
  const [mode, setMode] = useState('role');
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('user');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [caption, setCaption] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [saveMessage, setSaveMessage] = useState('');
  const roleFilter = useMemo(() => resolveRoleFilter(roleCode, roleName), [roleCode, roleName]);
  const canUseRoleMode = Boolean(roleFilter);
  const canUseGroupMode = Boolean(groupCode);

  const clearPreview = () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = '';
    setPhotoPreview('');
    setPhotoFile(null);
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
  }, []);

  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    videoRef.current.srcObject = streamRef.current;
    videoRef.current.play().catch(() => {});
  }, [cameraActive]);

  const startCamera = async (nextFacing = facingMode) => {
    setCameraError('');
    setSaveMessage('');
    if (mode === 'role' && !canUseRoleMode) {
      setCameraError(t('Ton rôle définitif sera révélé après la création des cinq groupes.'));
      return;
    }
    if (mode === 'group' && !canUseGroupMode) {
      setCameraError(t('La photo de groupe sera disponible après ton attribution à un groupe.'));
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t('La caméra nécessite un navigateur compatible et une connexion HTTPS.'));
      return;
    }
    try {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
      });
      streamRef.current = stream;
      setFacingMode(nextFacing);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setCameraActive(true);
    } catch (error) {
      const message = error?.name === 'NotAllowedError'
        ? t('Autorise l’accès à la caméra dans ton navigateur, puis réessaie.')
        : error?.name === 'NotFoundError'
          ? t('Aucune caméra n’a été détectée sur cet appareil.')
          : t('Impossible d’ouvrir la caméra. Vérifie les permissions de ton appareil.');
      setCameraError(message);
      setCameraActive(false);
    }
  };

  const switchMode = (nextMode) => {
    if (nextMode === 'role' && !canUseRoleMode) return;
    if (nextMode === 'group' && !canUseGroupMode) return;
    setMode(nextMode);
    clearPreview();
    setCaption(nextMode === 'group'
      ? `${t('Photo de groupe — Mafia Experience')} — ${groupCode}`
      : `${t('Portrait secret')} — ${roleName}`);
    setSaveMessage('');
    setCameraError('');
  };

  const setPhotoFromCanvas = async (canvas, photoMode) => {
    const nextFile = await canvasToJpeg(canvas, `mafia-experience-${photoMode}-${Date.now()}.jpg`);
    clearPreview();
    const url = URL.createObjectURL(nextFile);
    previewUrlRef.current = url;
    setPhotoFile(nextFile);
    setPhotoPreview(url);
    setConsent(false);
    setCameraError('');
    setSaveMessage('');
    stopCamera();
  };

  const capturePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError(t('La caméra est encore en cours de démarrage. Réessaie dans un instant.'));
      return;
    }
    try {
      const canvas = drawMafiaFrame(video, video.videoWidth, video.videoHeight, {
        mode,
        roleName,
        roleFilter,
        groupCode,
        playerCode,
        locale,
      });
      await setPhotoFromCanvas(canvas, mode);
    } catch (error) {
      setCameraError(t(error?.message || 'Impossible de créer la photo. Réessaie.'));
    }
  };

  const handleFileSelect = async (event) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;
    if (!selected.type.startsWith('image/')) {
      setCameraError(t('Choisis un fichier image valide.'));
      return;
    }
    if ((mode === 'role' && !canUseRoleMode) || (mode === 'group' && !canUseGroupMode)) {
      setCameraError(t('Attribue ton rôle et ton groupe avant de créer ce souvenir.'));
      return;
    }
    let objectUrl = '';
    try {
      const loaded = await loadImageFile(selected);
      objectUrl = loaded.url;
      const image = loaded.image;
      const canvas = drawMafiaFrame(image, image.naturalWidth, image.naturalHeight, {
        mode,
        roleName,
        roleFilter,
        groupCode,
        playerCode,
        locale,
      });
      await setPhotoFromCanvas(canvas, mode);
    } catch (error) {
      setCameraError(t(error?.message || 'Impossible de créer la photo. Réessaie.'));
    } finally {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    }
  };

  const savePhoto = async (event) => {
    event.preventDefault();
    if (!photoFile || !consent) return;
    setBusy(true);
    setCameraError('');
    setSaveMessage('');
    try {
      await uploadMemory(eventId, userId, photoFile, caption, consent);
      setSaveMessage(t('Photo enregistrée dans tes souvenirs privés.'));
      clearPreview();
      setConsent(false);
      setCaption('');
      await onUploaded?.();
    } catch (error) {
      setCameraError(t(error?.message || 'Une erreur est survenue.'));
    } finally {
      setBusy(false);
    }
  };

  const downloadPhoto = () => {
    if (!photoPreview) return;
    const link = document.createElement('a');
    link.href = photoPreview;
    link.download = `mafia-experience-${mode}-${groupCode || 'souvenir'}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const activeAccent = mode === 'role' ? (roleFilter?.accent || '#d43b50') : '#d43b50';
  const activeFilterLabel = mode === 'role' ? t(roleFilter?.label || '') : t('Cadre officiel Tcheezebox');

  return <Panel title={t('Photobooth secret')} eyebrow={t('VOTRE PERSONNAGE. VOTRE CADRE.')} className="photobooth-panel">
    <p className="muted-copy photobooth-intro">{t('Prends un portrait avec le filtre de ton rôle ou une photo de groupe avec le cadre Mafia Experience.')}</p>
    <div className="photobooth-modes" role="group" aria-label={t('Mode photo')}>
      <button type="button" className={`photobooth-mode${mode === 'role' ? ' active' : ''}`} onClick={() => switchMode('role')} disabled={!canUseRoleMode}>
        <Shield size={16}/><span>{t('Filtre de mon rôle')}</span>
      </button>
      <button type="button" className={`photobooth-mode${mode === 'group' ? ' active' : ''}`} onClick={() => switchMode('group')} disabled={!canUseGroupMode}>
        <Users size={16}/><span>{t('Photo de groupe')}</span>
      </button>
    </div>

    <div className="photobooth-filter-info" style={{ '--photobooth-accent': activeAccent }}>
      <span className="photobooth-filter-dot"/>
      <div>
        <strong>{activeFilterLabel || t('Filtre disponible après attribution du rôle')}</strong>
        <small>{mode === 'role'
          ? t('Ce filtre est privé et correspond à ton rôle secret.')
          : `${t('Cadre collectif')} · ${groupCode || t('Groupe non attribué')}`}</small>
      </div>
    </div>

    <div className={`photobooth-stage photobooth-stage-${mode} ${cameraActive ? 'camera-on' : ''}`} style={{ '--photobooth-accent': activeAccent }}>
      {photoPreview ? <img className="photobooth-preview" src={photoPreview} alt={t('Aperçu de la photo avec filtre')}/> : cameraActive ? <>
        <video
          ref={videoRef}
          className={`photobooth-video ${mode === 'role' ? 'role-filter-active' : 'group-filter-active'}`}
          style={{ filter: mode === 'role' ? (roleFilter?.liveFilter || 'none') : 'none' }}
          playsInline muted autoPlay
        />
        {mode === 'role' && roleFilter?.tint && <div className="photobooth-role-tint" style={{ background: roleFilter.tint }}/>}
        {mode === 'group' && <div className="photobooth-group-tint"/>}
        <div className="photobooth-live-frame" style={{ borderColor: activeAccent }}>
          <div className="photobooth-live-brand"><span>MAFIA EXPERIENCE</span><small>TCHEEZEBOX LIVE 2030</small></div>
          <div className="photobooth-live-title">
            <strong>{mode === 'group' ? (groupCode || t('PHOTO DE GROUPE')) : roleName}</strong>
            <small>{mode === 'group' ? t('ONE NIGHT · FOUR ROLES · ONE STORY') : t('IDENTITÉ SECRÈTE')}</small>
          </div>
          {mode === 'group' && <span className="photobooth-group-stamp">{t('PHOTO DE GROUPE')} · {groupCode}</span>}
        </div>
      </> : <div className="photobooth-placeholder">
        <Camera size={42}/>
        <strong>{t('Ton moment. Ton histoire.')}</strong>
        <span>{mode === 'group'
          ? (canUseGroupMode ? `${t('Réunis les quatre membres de')} ${groupCode} ${t('et prépare la photo.')}` : t('La photo de groupe sera disponible après ton attribution à un groupe.'))
          : (canUseRoleMode ? `${t('Le filtre affichera ton rôle :')} ${roleName}` : t('Ton rôle définitif sera révélé après la création des cinq groupes.'))}</span>
      </div>}
    </div>

    {cameraError && <p className="photobooth-error" role="alert">{cameraError}</p>}
    {saveMessage && <p className="photobooth-success"><CheckCircle2 size={15}/>{saveMessage}</p>}

    <div className="photobooth-actions">
      {!cameraActive && !photoPreview && <button type="button" className="button button-primary" onClick={() => startCamera()} disabled={(mode === 'role' && !canUseRoleMode) || (mode === 'group' && !canUseGroupMode)}><Camera size={16}/>{t('Ouvrir la caméra')}</button>}
      {cameraActive && <>
        <button type="button" className="button button-primary" onClick={capturePhoto}><Camera size={16}/>{t('Prendre la photo')}</button>
        <button type="button" className="button button-outline" onClick={() => startCamera(facingMode === 'user' ? 'environment' : 'user')}><SwitchCamera size={16}/>{t('Changer caméra')}</button>
        <button type="button" className="button button-ghost" onClick={stopCamera}><CameraOff size={16}/>{t('Fermer')}</button>
      </>}
      {photoPreview && <>
        <button type="button" className="button button-outline" onClick={() => { clearPreview(); setSaveMessage(''); }}><RefreshCw size={16}/>{t('Reprendre')}</button>
        <button type="button" className="button button-outline" onClick={downloadPhoto}><Download size={16}/>{t('Télécharger')}</button>
        <button type="button" className="button button-ghost" onClick={() => { clearPreview(); setCameraError(''); }}><X size={16}/>{t('Supprimer')}</button>
      </>}
    </div>

    {!cameraActive && !photoPreview && ((mode === 'role' && canUseRoleMode) || (mode === 'group' && canUseGroupMode)) && <label className="photobooth-upload">
      <ImagePlus size={15}/>{t('Ou choisir une photo depuis mon téléphone')}
      <input type="file" accept="image/*" onChange={handleFileSelect}/>
    </label>}

    {photoFile && <form className="form-stack compact-form photobooth-save" onSubmit={savePhoto}>
      <label>{t('Légende')}<input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('Un souvenir de l’enquête…')}/></label>
      <label className="consent-label"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}/><span>{t('J’accepte de conserver cette photo dans mes souvenirs privés. Elle ne sera pas visible par les autres participants.')}</span></label>
      <button className="button button-primary" disabled={busy || !consent}><ImagePlus size={16}/>{busy ? t('Enregistrement…') : t('Enregistrer le souvenir')}</button>
    </form>}

    {memories.length > 0 && <div className="photobooth-gallery"><div className="photobooth-gallery-title"><strong>{t('Mes souvenirs')}</strong><span>{memories.length}</span></div><div className="memory-grid">{memories.map((memory) => <div className="memory-item" key={memory.id}>{memoryUrls[memory.id] ? <img src={memoryUrls[memory.id]} alt={memory.caption || t('Souvenir personnel')}/> : <Camera size={24}/>}<span>{memory.caption || t('Souvenir')}</span></div>)}</div></div>}
    <p className="small-text muted-copy photobooth-privacy">{t('Les photos sont privées par défaut. Une photo de groupe enregistrée ici reste dans ton espace personnel.')}</p>
  </Panel>;
}
