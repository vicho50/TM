import { CalendarRange, Crosshair, FileUser, SlidersHorizontal, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { GameId } from '@/domain/types';

/** Rutas de la aplicación en un solo lugar, para no repetir strings sueltos. */
export const ROUTES = {
  landing: '/',
  home: '/inicio',
  login: '/login',
  register: '/registro',
  profile: '/perfil',
  settings: '/configuracion',
  matches: '/coincidencias',
  schedule: '/agenda',
  friends: '/amigos',
  sessionDetail: '/agenda/:sessionId',
  player: '/jugadores/:userId',
  /**
   * Página a la que Steam devuelve al usuario (spec 013, D3). Va fuera de las rutas protegidas y de
   * `PROTECTED_PATHS`: sin sesión no se recuerda para continuar después de iniciar sesión (RF-7).
   */
  steamReturn: '/verificar/steam',
  /** Verificación de cuenta de LoL con Riot Games (spec 014, O-2, RF-2, RF-45, RF-46). */
  riotVerify: '/verificar/riot',
  /**
   * Spec 021: pantallas de los correos. Sirven con o sin sesión, así que van fuera de las dos
   * guardas; las dos con token son las direcciones que arma el servidor.
   */
  verifyEmail: '/verificar/correo',
  forgotPassword: '/recuperar',
  resetPassword: '/restablecer',
  confirmEmail: '/correo/confirmar',
  recoverAccount: '/recuperar-cuenta',
} as const;

export type RoutePath = (typeof ROUTES)[keyof typeof ROUTES];

/** Parámetro de consulta de la pestaña de juego de la ficha (spec 008, RF-4, RF-20). */
export const PLAYER_TAB_PARAM = 'juego';

/** Prefijo de la ficha de otro jugador (spec 008, RF-1). */
const PLAYER_PATH_PREFIX = '/jugadores/';

/** Dirección de la ficha de un jugador, con su pestaña si se indica (spec 008, RF-2). */
export function playerPath(userId: string, gameId?: GameId): string {
  const base = `${PLAYER_PATH_PREFIX}${encodeURIComponent(userId)}`;
  return gameId ? `${base}?${PLAYER_TAB_PARAM}=${gameId}` : base;
}

/** Prefijo del detalle de una sesión (spec 009, RF-1). */
const SESSION_PATH_PREFIX = '/agenda/';

/** Dirección del detalle de una sesión; el identificador se codifica (spec 009, RF-2). */
export function sessionPath(sessionId: string): string {
  return `${SESSION_PATH_PREFIX}${encodeURIComponent(sessionId)}`;
}

/** Rutas que exigen sesión; las specs 008, 009 y 014 añaden las suyas (plan 3.5). */
const PROTECTED_PATHS: readonly string[] = [
  ROUTES.home,
  ROUTES.profile,
  ROUTES.settings,
  ROUTES.matches,
  ROUTES.schedule,
  ROUTES.friends,
  ROUTES.riotVerify,
];

/**
 * `true` si `pathname` (sin parámetros de consulta) es una ruta protegida (RF-7, RF-24, RF-25);
 * la ficha de jugador, por su prefijo `/jugadores/` (spec 008, RF-1), y el detalle de una
 * sesión, por `/agenda/` (spec 009, RF-1).
 */
export function isProtectedPath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return (
    PROTECTED_PATHS.includes(normalized) ||
    normalized.startsWith(PLAYER_PATH_PREFIX) ||
    normalized.startsWith(SESSION_PATH_PREFIX)
  );
}

/**
 * `true` solo para la agenda (`/agenda`, con o sin barra final). El detalle `/agenda/:id` es
 * «salir de la agenda» (spec 016, RF-15, RF-30, Definiciones).
 */
export function isSchedulePath(pathname: string): boolean {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return normalized === ROUTES.schedule;
}

/** Índice del expediente: las secciones de la navegación principal. */
export const NAV_ITEMS: { to: RoutePath; label: string; folio: string; icon: LucideIcon }[] = [
  { to: ROUTES.profile, label: 'Mi ficha', folio: '01', icon: FileUser },
  { to: ROUTES.matches, label: 'Coincidencias', folio: '02', icon: Crosshair },
  { to: ROUTES.schedule, label: 'Agenda', folio: '03', icon: CalendarRange },
  { to: ROUTES.friends, label: 'Amigos', folio: '04', icon: Users },
  { to: ROUTES.settings, label: 'Configuración', folio: '05', icon: SlidersHorizontal },
];
