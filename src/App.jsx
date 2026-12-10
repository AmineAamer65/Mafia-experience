import { Navigate, Route, Routes } from 'react-router-dom';
import LandingPage from './pages/LandingPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import PasswordRecoveryPage from './pages/PasswordRecoveryPage.jsx';
import InvitePage from './pages/InvitePage.jsx';
import JoinPage from './pages/JoinPage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import ContactPage from './pages/ContactPage.jsx';
import AdminDashboard from './pages/AdminDashboard.jsx';
import ParticipantDashboard from './pages/ParticipantDashboard.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';

export default function App() {
  return <Routes>
    <Route path="/" element={<LandingPage/>}/>
    <Route path="/login" element={<AuthPage mode="login"/>}/>
    <Route path="/register" element={<AuthPage mode="register"/>}/>
    <Route path="/forgot-password" element={<PasswordRecoveryPage mode="forgot"/>}/>
    <Route path="/reset-password" element={<PasswordRecoveryPage mode="reset"/>}/>
    <Route path="/about" element={<AboutPage/>}/>
    <Route path="/presentation" element={<AboutPage/>}/>
    <Route path="/contact" element={<ContactPage/>}/>
    <Route path="/invite/:token" element={<InvitePage/>}/>
    <Route path="/join/:token" element={<JoinPage/>}/>
    <Route element={<ProtectedRoute requiredRole="admin"/>}><Route path="/admin" element={<AdminDashboard/>}/></Route>
    <Route element={<ProtectedRoute requiredRole="participant"/>}><Route path="/participant" element={<ParticipantDashboard/>}/></Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}
