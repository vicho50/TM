import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Working } from '@/shared/components/States';
import { LOADING_TEXT } from '@/shared/utils/copy';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';
import { ProtectedRoute, PublicOnlyRoute } from './ProtectedRoute';
import { ROUTES } from './routes';

/**
 * Cada vista se carga bajo demanda: la pantalla de acceso no descarga el código
 * de la agenda ni de las coincidencias, y agregar vistas nuevas no engorda el
 * paquete inicial.
 */
const LoginPage = lazy(() => import('@/features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/pages/RegisterPage'));
const ProfilePage = lazy(() => import('@/features/profile/pages/ProfilePage'));
const SettingsPage = lazy(() => import('@/features/profile/pages/SettingsPage'));
const ConfirmEmailPage = lazy(() => import('@/features/security/pages/ConfirmEmailPage'));
const RecoverAccountPage = lazy(() => import('@/features/security/pages/RecoverAccountPage'));
const FriendsPage = lazy(() => import('@/features/friends/pages/FriendsPage'));
const MatchesPage = lazy(() => import('@/features/matches/pages/MatchesPage'));
const SchedulePage = lazy(() => import('@/features/sessions/pages/SchedulePage'));
const SessionDetailPage = lazy(() => import('@/features/sessions/pages/SessionDetailPage'));
const PlayerPage = lazy(() => import('@/features/players/pages/PlayerPage'));
const SteamReturnPage = lazy(() => import('@/features/steam/pages/SteamReturnPage'));
const RiotVerifyPage = lazy(() => import('@/features/riot/pages/RiotVerifyPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const HomePage = lazy(() => import('@/features/home/pages/HomePage'));
const VerifyEmailPage = lazy(() => import('@/features/recovery/pages/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('@/features/recovery/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/recovery/pages/ResetPasswordPage'));

/**
 * Reglas de sesión de las rutas (RF-25, RF-28, RF-33): las públicas (entrada, login
 * y registro) viven bajo `PublicOnlyRoute`, las vistas de la aplicación bajo
 * `ProtectedRoute`, y `*` queda fuera de las dos, de modo que «no encontrada» se
 * muestra con o sin sesión sin llevar a login ni recordar ruta de origen.
 */
export function AppRouter() {
  return (
    <Suspense fallback={<Working label={LOADING_TEXT} />}>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path={ROUTES.landing} element={<LandingPage />} />
          <Route element={<AuthLayout />}>
            <Route path={ROUTES.login} element={<LoginPage />} />
            <Route path={ROUTES.register} element={<RegisterPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path={ROUTES.home} element={<HomePage />} />
            <Route path={ROUTES.profile} element={<ProfilePage />} />
            <Route path={ROUTES.settings} element={<SettingsPage />} />
            <Route path={ROUTES.friends} element={<FriendsPage />} />
            <Route path={ROUTES.matches} element={<MatchesPage />} />
            <Route path={ROUTES.schedule} element={<SchedulePage />} />
            {/* Detalle de una sesión (spec 009, RF-1): protegido y diferido como las demás. */}
            <Route path={ROUTES.sessionDetail} element={<SessionDetailPage />} />
            {/* Ficha de otro jugador (spec 008, RF-1): protegida y diferida como las demás. */}
            <Route path={ROUTES.player} element={<PlayerPage />} />
            {/* Verificación de cuenta de LoL con Riot Games (spec 014, O-2, RF-2, RF-45, RF-46). */}
            <Route path={ROUTES.riotVerify} element={<RiotVerifyPage />} />
          </Route>
        </Route>

        {/* Spec 021: enlaces de los correos y recuperación, con o sin sesión. */}
        <Route element={<AuthLayout />}>
          <Route path={ROUTES.verifyEmail} element={<VerifyEmailPage />} />
          <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
          <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />
          <Route path={ROUTES.confirmEmail} element={<ConfirmEmailPage />} />
          <Route path={ROUTES.recoverAccount} element={<RecoverAccountPage />} />
        </Route>

        {/*
          Página de vuelta de Steam (spec 013, D3, RF-7): fuera de `ProtectedRoute` y de
          `PublicOnlyRoute` a propósito. Sin sesión lleva a login sin recordar esta dirección.
        */}
        <Route path={ROUTES.steamReturn} element={<SteamReturnPage />} />

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}
