import { useEffect, Suspense } from 'react';
import { lazyPage } from './lib/lazyPage';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/useAuth';
import { safeRedirect } from './lib/redirect';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
// Telas internas carregam sob demanda: a página inicial abre leve, sem os gráficos
const Dashboard = lazyPage(() => import('./pages/Dashboard'));
const Transactions = lazyPage(() => import('./pages/Transactions'));
const Categories = lazyPage(() => import('./pages/Categories'));
const Month = lazyPage(() => import('./pages/Month'));
const More = lazyPage(() => import('./pages/More'));
const Profile = lazyPage(() => import('./pages/Profile'));
const Numbers = lazyPage(() => import('./pages/Numbers'));
const Unsubscribe = lazyPage(() => import('./pages/Unsubscribe'));
const Privacy = lazyPage(() => import('./pages/Privacy'));
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword'));
const ResetPassword = lazyPage(() => import('./pages/ResetPassword'));
import Layout from './components/Layout';
import Toaster from './components/Toaster';
import VoiceNotice from './components/VoiceNotice';

function PrivateRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  // replace: o botão Voltar não volta para uma tela que exige login.
  // Guarda o destino (ex.: /registrar vindo do atalho do iPhone) pra voltar depois do login.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;

  return (
    <Layout>
      <Suspense fallback={null}>{children}</Suspense>
    </Layout>
  );
}

// Login e cadastro: quem já está logado vai direto ao dashboard, ou de volta
// para onde ia antes do login (ex.: /registrar?texto=... vindo do atalho do iPhone)
function PublicRoute({ children }) {
  const { user } = useAuth();
  const { state } = useLocation();

  if (user) return <Navigate to={safeRedirect(state?.from)} replace />;

  return children;
}

// Página inicial: quem tem conta vai ao app; quem está na demo pode voltar ao site
// (?site=1 deixa quem tem conta ver o site, pelo link em Mais > Sobre)
function LandingRoute({ children }) {
  const { user } = useAuth();
  const { search } = useLocation();

  if (user && !user.demo && !new URLSearchParams(search).has('site')) return <Navigate to="/dashboard" replace />;

  return children;
}

// Endereços desconhecidos: o destino depende de haver sessão
function FallbackRoute() {
  const { user } = useAuth();

  return <Navigate to={user ? '/dashboard' : '/'} replace />;
}

// /demo: link direto para a demonstração (bom para colocar no currículo)
function DemoRoute() {
  const { startDemo } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    navigate(startDemo() ? '/dashboard' : '/', { replace: true });
  }, [startDemo, navigate]);

  return null;
}

// /planning virou Mês: links antigos (como os do e-mail) abrem a aba certa
function PlanningRedirect() {
  const { hash } = useLocation();
  const tab = hash === '#contas' ? 'contas' : 'orcamento';
  return <Navigate to={`/month?aba=${tab}`} replace />;
}

function App() {
  return (
    <>
      <Toaster />
      <VoiceNotice />
      <Routes>
        <Route
          path="/"
          element={
            <LandingRoute>
              <Landing />
            </LandingRoute>
          }
        />
        <Route path="/demo" element={<DemoRoute />} />
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicRoute>
              <Register />
            </PublicRoute>
          }
        />
        <Route
          path="/esqueci-senha"
          element={
            <PublicRoute>
              <Suspense fallback={null}>
                <ForgotPassword />
              </Suspense>
            </PublicRoute>
          }
        />
        {/* Link do e-mail. Abre mesmo logado: quem pediu pode estar em outro aparelho */}
        <Route
          path="/redefinir-senha"
          element={
            <Suspense fallback={null}>
              <ResetPassword />
            </Suspense>
          }
        />
        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              <Dashboard />
            </PrivateRoute>
          }
        />
        {/* Atalho do iPhone: /registrar?texto=... abre o cartão de conferir, nunca salva sozinho */}
        <Route
          path="/registrar"
          element={
            <PrivateRoute>
              <Dashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/transactions"
          element={
            <PrivateRoute>
              <Transactions />
            </PrivateRoute>
          }
        />
        <Route
          path="/categories"
          element={
            <PrivateRoute>
              <Categories />
            </PrivateRoute>
          }
        />
        <Route
          path="/month"
          element={
            <PrivateRoute>
              <Month />
            </PrivateRoute>
          }
        />
        <Route
          path="/more"
          element={
            <PrivateRoute>
              <More />
            </PrivateRoute>
          }
        />
        <Route
          path="/perfil"
          element={
            <PrivateRoute>
              <Profile />
            </PrivateRoute>
          }
        />
        {/* Números dos testadores: a tela existe para todos, os dados só vêm para a conta do dono */}
        <Route
          path="/numeros"
          element={
            <PrivateRoute>
              <Numbers />
            </PrivateRoute>
          }
        />
        <Route path="/planning" element={<PlanningRedirect />} />
        {/* Link do e-mail: abre com ou sem login */}
        <Route
          path="/digest/unsubscribe"
          element={
            <Suspense fallback={null}>
              <Unsubscribe />
            </Suspense>
          }
        />
        {/* Pública: o Google Play pede o endereço da política de privacidade */}
        <Route
          path="/privacidade"
          element={
            <Suspense fallback={null}>
              <Privacy />
            </Suspense>
          }
        />
        <Route path="*" element={<FallbackRoute />} />
      </Routes>
    </>
  );
}

export default App;