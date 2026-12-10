import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, QrCode, ShieldAlert } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { redeemInvitation } from '../lib/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function InvitePage() {
  const { token } = useParams();
  const { user, loading } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();
  const [status, setStatus] = useState('waiting');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    if (!user || loading || !token) return undefined;
    setStatus('loading');
    redeemInvitation(token, locale).then((result) => {
      if (!alive) return;
      setStatus('success'); setMessage(result?.message || t('Invitation validée. Ton personnage secret et tes missions sont disponibles dans ton espace personnel.'));
      setTimeout(() => navigate('/participant'), 1400);
    }).catch((error) => { if (alive) { setStatus('error'); setMessage(t(error.message)); } });
    return () => { alive = false; };
  }, [user, loading, token, navigate, locale, t]);

  return <><SiteHeader compact/><main className="simple-state"><div className="simple-state-card">{status === 'success' ? <CheckCircle2 className="state-success" size={42}/> : status === 'error' ? <ShieldAlert className="state-error" size={42}/> : <QrCode size={42}/>}<p className="eyebrow">{t('MAFIA EXPERIENCE / INVITATION')}</p><h1>{status === 'success' ? t('Invitation validée') : status === 'error' ? t('Invitation indisponible') : status === 'loading' ? t('Vérification en cours…') : t('Tu as été invité.')}</h1><p>{status === 'error' ? message : status === 'success' ? t(message) : user ? t('Nous associons cette invitation à ton compte.') : t('Connecte-toi ou crée ton compte avec l’adresse e-mail qui a reçu cette invitation. Ton rôle sera attribué automatiquement après validation.')}</p>{!user && <div className="hero-buttons"><Link className="button button-primary" to={`/login?invite=${token}`}>{t('Connexion')}</Link><Link className="button button-outline" to={`/register?invite=${token}`}>{t('Créer un compte')}</Link></div>}{status === 'error' && <Link to="/" className="text-link">{t('Retour à l’accueil')}</Link>}</div></main></>;
}
