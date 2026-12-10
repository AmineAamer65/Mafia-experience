import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield, LogOut, Languages, Volume2, VolumeX, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useSound } from '../context/SoundContext.jsx';

export default function SiteHeader({ compact = false }) {
  const { user, profile, signOut } = useAuth();
  const { locale, t, toggleLocale } = useLanguage();
  const { soundEnabled, isPlaying, needsUserGesture, toggleSound } = useSound();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const closeMenu = () => setMenuOpen(false);
  const handleLogout = async () => {
    try {
      await signOut();
      closeMenu();
      navigate('/');
    } catch (error) {
      window.alert(error.message);
    }
  };

  return (
    <header className="site-header">
      <Link to="/" className="brand" onClick={closeMenu}>
        <span className="brand-mark"><Shield size={18} /></span>
        <span>MAFIA <b>EXPERIENCE</b><small>{t('POWERED BY TCHEEZEBOX LIVE 2030')}</small></span>
      </Link>

      {!compact && (
        <nav className={`nav-links${menuOpen ? ' is-open' : ''}`} aria-label="Navigation principale">
          <Link to="/about" onClick={closeMenu}>{t('Présentation')}</Link>
          <a href="/#how-it-works" onClick={closeMenu}>{t('Parcours')}</a>
          <a href="/#photobooth" onClick={closeMenu}>{t('Photobooth')}</a>
          <Link to="/contact" onClick={closeMenu}>{t('Contact')}</Link>
          <span className="mobile-nav-extra">
            {!user && <><Link to="/login" onClick={closeMenu}>{t('Connexion')}</Link><Link to="/register" onClick={closeMenu}>{t('Rejoindre')}</Link></>}
          </span>
        </nav>
      )}

      <div className="header-actions">
        <button className="language-toggle" type="button" onClick={toggleLocale} title={locale === 'fr' ? 'التبديل إلى العربية' : 'Passer en français'} aria-label={locale === 'fr' ? 'Passer en arabe' : 'Passer en français'}>
          <Languages size={15}/><span>{locale === 'fr' ? 'العربية' : 'Français'}</span>
        </button>
        <button className={`sound-toggle${needsUserGesture ? ' needs-gesture' : ''}`} type="button" onClick={toggleSound} title={needsUserGesture ? 'Cliquer pour démarrer la musique' : soundEnabled ? 'Désactiver la musique et les effets sonores' : 'Activer la musique suspense et les effets sonores'} aria-label={needsUserGesture ? 'Cliquer pour démarrer la musique' : soundEnabled ? 'Désactiver la musique et les effets sonores' : 'Activer la musique suspense et les effets sonores'} aria-pressed={soundEnabled} data-playing={isPlaying}>
          {soundEnabled ? <Volume2 size={17}/> : <VolumeX size={17}/>}
        </button>
        {user ? <><span className="user-chip">{profile?.full_name || user.email}</span><button className="icon-button" onClick={handleLogout} title={t('Déconnexion')} aria-label={t('Déconnexion')}><LogOut size={17}/></button></> : <><Link className="text-link" to="/login">{t('Connexion')}</Link><Link className="button button-small button-outline" to="/register">{t('Rejoindre')}</Link></>}
      </div>

      {!compact && <button className="mobile-menu-toggle" type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen}>
        {menuOpen ? <X size={19}/> : <Menu size={19}/>}
      </button>}
    </header>
  );
}
