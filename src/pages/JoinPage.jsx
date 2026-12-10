import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, LoaderCircle, ShieldAlert, Users } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { redeemSharedEventAccess } from '../lib/api.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function JoinPage() {
  const { token } = useParams();
  const { user, loading } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();
  const [status, setStatus] = useState('waiting');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    let redirectTimer;
    if (loading || !user || !token) return undefined;
    setStatus('loading');
    redeemSharedEventAccess(token, locale)
      .then((result) => {
        if (!alive) return;
        setStatus('success');
        setMessage(result?.message || 'Inscription confirmée. Ton rôle définitif sera révélé après la création des cinq groupes.');
        redirectTimer = window.setTimeout(() => navigate('/participant'), 1600);
      })
      .catch((error) => {
        if (!alive) return;
        setStatus('error');
        setMessage(t(error.message));
      });
    return () => {
      alive = false;
      if (redirectTimer) window.clearTimeout(redirectTimer);
    };
  }, [user, loading, token, locale, navigate, t]);

  const joinQuery = `?join=${encodeURIComponent(token || '')}`;
  return <><SiteHeader compact/><main className="simple-state"><div className="simple-state-card">
    {status === 'success' ? <CheckCircle2 className="state-success" size={42}/> : status === 'error' ? <ShieldAlert className="state-error" size={42}/> : status === 'loading' ? <LoaderCircle className="state-icon" size={42}/> : <Users size={42}/>}
    <p className="eyebrow">MAFIA EXPERIENCE / INSCRIPTION</p>
    <h1>{status === 'success' ? t('Inscription confirmée') : status === 'error' ? t('Inscription impossible') : status === 'loading' ? t('Validation de ton inscription…') : t('Rejoins l’enquête')}</h1>
    <p>{status === 'error' ? message : status === 'success' ? t(message) : user ? t('Nous vérifions ta place. Ton rôle définitif sera révélé après la création des cinq groupes.') : t('Crée ton compte ou connecte-toi pour rejoindre cet événement, dans la limite de 20 participants. Ton rôle définitif sera révélé après la création des cinq groupes.')}</p>
    {!user && !loading && <div className="hero-buttons"><Link className="button button-primary" to={`/register${joinQuery}`}>{t('Créer un compte')}</Link><Link className="button button-outline" to={`/login${joinQuery}`}>{t('Connexion')}</Link></div>}
    {status === 'error' && <Link to="/" className="text-link">{t('Retour à l’accueil')}</Link>}
  </div></main></>;
}
