import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Shield } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

// Use the configured public URL when provided; otherwise use the current site origin.
// This avoids redirecting production users to an outdated hard-coded Vercel domain.
const configuredAppUrl = import.meta.env.VITE_APP_URL?.trim();
const authRedirectBase = configuredAppUrl && !/localhost|127\.0\.0\.1/i.test(configuredAppUrl)
  ? configuredAppUrl
  : window.location.origin;

export default function AuthPage({ mode = 'login' }) {
  const { t } = useLanguage();
  const isRegister = mode === 'register';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const inviteToken = params.get('invite');
  const joinToken = params.get('join');
  const accessPath = joinToken ? `/join/${joinToken}` : inviteToken ? `/invite/${inviteToken}` : '/participant';
  const accessQuery = joinToken ? `?join=${encodeURIComponent(joinToken)}` : inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : '';
  const confirmationPath = joinToken
    ? `/join/${encodeURIComponent(joinToken)}`
    : inviteToken
      ? `/invite/${encodeURIComponent(inviteToken)}`
      : '/login';
  const emailRedirectTo = new URL(confirmationPath, authRedirectBase).toString();

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault(); setError(''); setMessage('');
    if (!isSupabaseConfigured) { setError(t('Supabase n’est pas encore configuré. Consultez le README du projet.')); return; }
    setBusy(true);
    try {
      if (isRegister) {
        const { data, error: authError } = await supabase.auth.signUp({
          email: form.email, password: form.password,
          options: { data: { full_name: form.name }, emailRedirectTo },
        });
        if (authError) throw authError;
        if (data.session) navigate(accessPath);
        else setMessage(t('Vérifiez votre boîte e-mail pour confirmer votre adresse, puis reconnectez-vous.'));
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password });
        if (authError) throw authError;
        navigate(accessPath);
      }
    } catch (err) { setError(t(err.message) || t('Une erreur est survenue.')); }
    finally { setBusy(false); }
  };

  return <><SiteHeader compact/><main className="auth-shell"><div className="auth-aside"><Link to="/" className="back-link"><ArrowLeft size={16}/> {t('Retour à l’accueil')}</Link><div><div className="auth-emblem"><Shield size={32}/></div><p className="eyebrow">{t('MAFIA EXPERIENCE / ACCESS')}</p><h1>{isRegister ? t('Ton histoire\ncommence ici.') : t('L’enquête\ncontinue.')}</h1><p>{t('Une identité secrète t’attend. Garde-la pour toi.')}</p></div><span className="auth-aside-foot">{t('TRUST NO ONE. EXPERIENCE EVERYTHING.')}</span></div><div className="auth-form-wrap"><div className="auth-form-card"><p className="eyebrow">{isRegister ? t('CREATE YOUR IDENTITY') : t('WELCOME BACK')}</p><h2>{isRegister ? t('Créer un compte') : t('Se connecter')}</h2><p className="muted-copy">{isRegister ? t('Rejoins l’expérience et prépare ton entrée dans l’enquête.') : t('Connecte-toi pour accéder à ton espace personnel.')}</p>
      <form onSubmit={submit} className="form-stack">{isRegister && <label>{t('Nom complet')}<input name="name" value={form.name} onChange={update} placeholder={t('Ton nom')} required minLength={2}/></label>}<label>{t('Adresse e-mail')}<input name="email" type="email" value={form.email} onChange={update} placeholder="nom@exemple.com" autoComplete="email" required/></label><label>{t('Mot de passe')}<div className="password-wrap"><input name="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={update} placeholder="••••••••" autoComplete={isRegister ? 'new-password' : 'current-password'} minLength={8} required/><button type="button" className="password-toggle" onClick={()=>setShowPassword(!showPassword)} aria-label={t('Afficher ou masquer le mot de passe')}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>{isRegister && <small>{t('8 caractères minimum.')}</small>}</label>
      {error && <div className="alert alert-error">{error}</div>}{message && <div className="alert alert-success">{message}</div>}<button className="button button-primary button-full" disabled={busy}>{busy ? t('Chargement…') : isRegister ? t('Créer mon compte') : t('Accéder à mon espace')}</button></form>
      {!isRegister && <p className="auth-switch"><Link to="/forgot-password">{t('Mot de passe oublié ?')}</Link></p>}
      <p className="auth-switch">{isRegister ? t('Tu as déjà un compte ?') : t('Pas encore de compte ?')} <Link to={isRegister ? `/login${accessQuery}` : `/register${accessQuery}`}>{isRegister ? t('Se connecter') : t('Créer un compte')}</Link></p>
    </div></div></main></>;
}
