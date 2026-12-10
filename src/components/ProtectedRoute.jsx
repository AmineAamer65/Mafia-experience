import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { isSupabaseConfigured } from '../lib/supabase.js';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function ProtectedRoute({ requiredRole }) {
  const { user, profile, loading } = useAuth();
  const { t } = useLanguage();
  if (!isSupabaseConfigured) return <Navigate to="/" replace />;
  if (loading) return <div className="screen-center"><div className="spinner"/><p>{t('Chargement de votre espace…')}</p></div>;
  if (!user) return <Navigate to="/login" replace />;
  if (!profile) return <div className="screen-center"><p>{t('Votre profil est en cours de préparation. Actualisez la page dans quelques instants.')}</p></div>;
  if (requiredRole && profile.app_role !== requiredRole) return <Navigate to={profile.app_role === 'admin' ? '/admin' : '/participant'} replace />;
  return <Outlet />;
}
