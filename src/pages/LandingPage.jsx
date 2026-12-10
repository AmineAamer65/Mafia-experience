import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, Camera, Fingerprint, ScanLine, Sparkles } from 'lucide-react';
import SiteHeader from '../components/SiteHeader.jsx';
import { useLanguage } from '../context/LanguageContext.jsx';

const stages = [
  ['01', 'Avant l’événement', 'Reçois ton invitation digitale, découvre ton identité secrète et prépare tes premières missions.'],
  ['02', 'Pendant l’enquête', 'Explore les indices, accomplis tes missions, forme des alliances et participe au vote.'],
  ['03', 'Photo-preuve', 'Le Photobooth Tcheezebox devient une partie de l’histoire avec des photos personnalisées.'],
  ['04', 'Révélation finale', 'Les votes et les décisions conduisent au dénouement de l’enquête.'],
  ['05', 'Souvenirs numériques', 'Retrouve tes photos, ton personnage et les souvenirs de l’expérience.'],
];

export default function LandingPage() {
  const { t } = useLanguage();
  return <><SiteHeader />
    <main>
      <section className="hero-shell">
        <div className="hero-grid">
          <div className="hero-copy">
            <p className="eyebrow"><span className="live-dot"/> {t('UNE EXPÉRIENCE PHYGITALE INTERACTIVE')}</p>
            <h1>{t('NE FAITES')}<br/>{t('CONFIANCE')}<br/>{t('À PERSONNE.')}<br/><em>{t('VIVEZ')}</em><br/>{t('L’ENQUÊTE.')}</h1>
            <p className="hero-lead">{t('Une identité secrète. Des missions. Des indices. Une seule question : à qui peux-tu faire confiance ?')}</p>
            <div className="hero-buttons"><Link to="/register" className="button button-primary">{t('Entrer dans l’expérience')} <ArrowRight size={17}/></Link><a href="#how-it-works" className="button button-ghost">{t('Découvrir le concept')} <ArrowDown size={16}/></a></div>
            <div className="hero-meta"><span><Fingerprint size={15}/> {t('IDENTITÉ SECRÈTE')}</span><span><ScanLine size={15}/> {t('ACCÈS QR')}</span><span><Camera size={15}/> {t('PHOTOBOOTH CONNECTÉ')}</span></div>
          </div>
          <div className="hero-art" aria-label="Visuel mystérieux de l'expérience">
            <div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="red-glow"/>
            <div className="case-file"><div className="case-top"><span>{t('CASE FILE / 2030')}</span><span className="case-stamp">{t('CLASSIFIED')}</span></div><div className="case-silhouette"><div className="silhouette-head"/><div className="silhouette-body"/><div className="target-ring"/></div><div className="case-bottom"><span>{t('SUBJECT UNKNOWN')}</span><span>{t('NO. 007')}</span></div></div>
            <span className="floating-note note-top">{t('WHO IS THE MAFIA?')}</span><span className="floating-note note-bottom">{t('YOUR STORY. YOUR CHOICES.')}</span>
          </div>
        </div>
        <div className="hero-bottom"><span>{t('01 — L’EXPÉRIENCE')}</span><span>{t('DÉFILEZ POUR ENQUÊTER ↓')}</span><span>{t('EST. 2030')}</span></div>
      </section>

      <section id="experience" className="section intro-section"><div className="section-kicker">{t('LE CONCEPT / 001')}</div><div className="intro-layout"><h2>{t('Tu ne regardes pas')}<br/>{t('l’histoire.')} <em>{t('Tu la vis.')}</em></h2><div><p className="large-copy">{t('Mafia Experience transforme un événement en enquête collective. Chaque participant reçoit un rôle secret et des missions qui influencent le déroulement de l’histoire.')}</p><p className="muted-copy">{t('Les alliances, les découvertes et les votes font évoluer le scénario. Le résultat n’est pas écrit à l’avance.')}</p></div></div></section>

      <section id="how-it-works" className="section stages-section"><div className="section-heading"><div><div className="section-kicker">{t('LE PARCOURS / 002')}</div><h2>{t('Une expérience en')}<br/><em>{t('trois temps.')}</em></h2></div><p>{t('Du premier scan au dernier souvenir, l’expérience continue avant, pendant et après l’événement.')}</p></div><div className="stage-grid">{stages.map(([num,title,desc])=><article className="stage-card" key={num}><span className="stage-number">{num}</span><div className="stage-line"/><h3>{t(title)}</h3><p>{t(desc)}</p></article>)}</div></section>

      <section id="photobooth" className="photo-section"><div className="photo-copy"><div className="section-kicker">{t('TCHEEZEBOX / 003')}</div><h2>{t('Chaque photo')}<br/>{t('cache un')} <em>{t('secret.')}</em></h2><p>{t('Le Photobooth n’est pas une simple animation : il devient un élément de l’enquête. Des photos personnalisées, des cadres liés aux personnages et des souvenirs à retrouver après l’événement.')}</p><Link to="/register" className="button button-primary">{t('Découvrir l’expérience')} <ArrowRight size={17}/></Link></div><div className="photo-frame"><div className="photo-frame-label">PREUVE / PHOTO 001</div><div className="photo-placeholder"><Camera size={54}/><span>{t('VOTRE PERSONNAGE')}<br/>{t('VOTRE MOMENT')}</span></div><div className="photo-frame-footer"><span>MAFIA EXPERIENCE</span><span>TCHEEZEBOX LIVE</span></div></div></section>

      <section className="final-cta"><Sparkles size={22}/><p className="eyebrow">{t('L’ENQUÊTE VOUS ATTEND')}</p><h2>{t('Prêt à découvrir')}<br/><em>{t('qui ment ?')}</em></h2><Link to="/register" className="button button-primary">{t('Rejoindre l’expérience')} <ArrowRight size={17}/></Link></section>
    </main><footer className="site-footer"><span>{t('© 2030 MAFIA EXPERIENCE')}</span><span>{t('POWERED BY TCHEEZEBOX LIVE')}</span><span>Musique : « Tensions Run High » — Soundridemusic</span><span>{t('NE FAITES CONFIANCE À PERSONNE.')}</span></footer>
  </>;
}
