import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/SiteHeader.jsx';
import { submitContactMessage } from '../lib/api.js';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function ContactPage() {
  const { t } = useLanguage();
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const update = (e) => setForm((current) => ({ ...current, [e.target.name]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      if (!isSupabaseConfigured) throw new Error(t('Le formulaire sera disponible après la configuration Supabase.'));
      await submitContactMessage(form.name.trim(), form.email.trim(), form.message.trim());
      setSent(true); setForm({ name: '', email: '', message: '' });
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };
  return <><SiteHeader/><main className="contact-shell"><div className="contact-intro"><Link to="/" className="back-link"><ArrowLeft size={16}/> {t('Retour à l’accueil')}</Link><p className="eyebrow">{t('CONTACT / 002')}</p><h1>{t('Une question ?')}<br/><em>{t('On vous écoute.')}</em></h1><p className="info-lead">{t('Pour une question sur Mafia Experience, les invitations ou le déroulement de l’événement, envoyez-nous un message via ce formulaire.')}</p></div><div className="contact-card"><p className="eyebrow">{t('SEND A MESSAGE')}</p><h2>{t('Contactez l’équipe')}</h2>{sent ? <div className="alert alert-success"><CheckCircle2 size={18}/>{t('Message enregistré. Merci de nous avoir contactés.')}</div> : <form className="form-stack" onSubmit={submit}><label>{t('Nom complet')}<input name="name" value={form.name} onChange={update} minLength={2} required placeholder={t('Votre nom')}/></label><label>{t('Adresse e-mail')}<input type="email" name="email" value={form.email} onChange={update} required placeholder="vous@exemple.com"/></label><label>{t('Message')}<textarea name="message" value={form.message} onChange={update} rows="6" minLength={10} required placeholder={t('Écrivez votre message…')}/></label>{error && <div className="alert alert-error">{t(error)}</div>}<button className="button button-primary button-full" disabled={busy}>{busy?t('Envoi…'):t('Envoyer le message')} <Send size={16}/></button><p className="small-text muted-copy">{t('Les informations de ce formulaire sont enregistrées dans l’espace de gestion du projet pour permettre à l’équipe de répondre.')}</p></form>}</div></main></>;
}
