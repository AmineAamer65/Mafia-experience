import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

// Use the configured public URL when supplied; otherwise use the current site origin.
// This keeps password-recovery links aligned with the Vercel domain currently in use.
const configuredAppUrl = import.meta.env.VITE_APP_URL?.trim();
const appBase = configuredAppUrl && !/localhost|127\.0\.0\.1/i.test(configuredAppUrl)
  ? configuredAppUrl
  : window.location.origin;

export default function PasswordRecoveryPage({ mode = 'forgot' }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!isSupabaseConfigured) {
      setError(t('Supabase n’est pas encore configuré. Consultez le README du projet.'));
      return;
    }
    if (mode === 'reset' && password !== confirmPassword) {
      setError(t('Les mots de passe ne correspondent pas.'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const redirectTo = new URL('/reset-password', appBase).toString();
        const { error: requestError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (requestError) throw requestError;
        setMessage(t('Si cette adresse est associée à un compte, un lien de réinitialisation vient d’être envoyé.'));
      } else {
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setMessage(t('Mot de passe modifié. Vous pouvez maintenant vous connecter.'));
        window.setTimeout(() => navigate('/login', { replace: true }), 1400);
      }
    } catch (err) {
      setError(t(err.message) || t('Une erreur est survenue.'));
    } finally {
      setBusy(false);
    }
  };

  const isReset = mode === 'reset';
  return <>
    <SiteHeader compact />
    <main className="auth-shell">
      <div className="auth-aside">
        <Link to="/login" className="back-link"><ArrowLeft size={16}/> {t('Retour à la connexion')}</Link>
        <div>
          <div className="auth-emblem"><Shield size={32}/></div>
          <p className="eyebrow">MAFIA EXPERIENCE / ACCESS</p>
          <h1>{isReset ? t('Choisis un nouveau mot de passe.') : t('Retrouve ton accès.')}</h1>
          <p>{t('Ton compte reste le même. Tu changes uniquement ton mot de passe.')}</p>
        </div>
        <span className="auth-aside-foot">NE FAITES CONFIANCE À PERSONNE. VIVEZ L’EXPÉRIENCE.</span>
      </div>
      <div className="auth-form-wrap">
        <div className="auth-form-card">
          <p className="eyebrow">{isReset ? t('NOUVEAU MOT DE PASSE') : t('RÉCUPÉRATION DU COMPTE')}</p>
          <h2>{isReset ? t('Réinitialiser le mot de passe') : t('Mot de passe oublié ?')}</h2>
          <p className="muted-copy">{isReset ? t('Choisis un mot de passe sécurisé pour ton compte.') : t('Saisis ton adresse e-mail. Nous t’enverrons un lien pour choisir un nouveau mot de passe.')}</p>
          <form onSubmit={submit} className="form-stack">
            {!isReset ? (
              <label>{t('Adresse e-mail')}
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" autoComplete="email" required />
              </label>
            ) : <>
              <label>{t('Nouveau mot de passe')}
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} autoComplete="new-password" required />
                <small>{t('8 caractères minimum.')}</small>
              </label>
              <label>{t('Confirmer le mot de passe')}
                <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={8} autoComplete="new-password" required />
              </label>
            </>}
            {error && <div className="alert alert-error">{error}</div>}
            {message && <div className="alert alert-success">{message}</div>}
            <button className="button button-primary button-full" disabled={busy}>
              {busy ? t('Chargement…') : isReset ? t('Enregistrer le nouveau mot de passe') : t('Envoyer le lien de réinitialisation')}
            </button>
          </form>
          <p className="auth-switch"><Link to="/login">{t('Retour à la connexion')}</Link></p>
        </div>
      </div>
    </main>
  </>;
}
