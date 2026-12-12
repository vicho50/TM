import { GAMES } from '@/domain/games';
import type { GameId } from '@/domain/types';
/**
 * Textos literales que fijan las specs 007 y 008. Única fuente: ningún otro archivo los
 * repite, de modo que se pueden buscar y comparar con la spec.
 */

/** Etiqueta de datos simulados y aviso global (RF-11, RF-22). */
export const SIMULATED_LABEL = 'Datos de demostración';

/** Texto de error sin mensaje (definiciones, RF-9, RF-20). */
export const NO_MESSAGE_TEXT = 'No se pudo conectar con el servidor. Inténtalo de nuevo.';

/** Dato ausente o no derivable (spec 008, RF-17; P62). */
export const NO_DATA_TEXT = 'Sin datos';

/** Consulta de sesión en curso (RF-5). */
export const LOADING_TEXT = 'Cargando…';

/** Escritura en curso (RF-20). */
export const SENDING_TEXT = 'Enviando…';

/** Texto de un 401 del inicio de sesión sin cuerpo legible (spec 002, RF-9; R22). */
/** Spec 022: el desafío del segundo paso venció o ya no vale. */
export const RESTART_LOGIN_TEXT = 'vuelve a escribir tu correo y contraseña';
export const BAD_CREDENTIALS_TEXT = 'correo o contraseña incorrectos';

/** Avisos fijos de login (RF-4, RF-7, RF-24). */
export const LOGIN_NOTICES = {
  expired: 'Tu sesión expiró. Vuelve a entrar.',
  otherTab: 'Se cerró o cambió la sesión en otra pestaña.',
  registered: 'Tu cuenta se creó; inicia sesión',
  accountRecovered: 'Tu cuenta se recuperó. Entra con el correo y la contraseña nuevos.',
  passwordChanged: 'Tu contraseña cambió. Entra con la nueva.',
} as const;

export type LoginNotice = keyof typeof LOGIN_NOTICES;

/** Botón de relectura y el texto que va junto a él (RF-18, RF-26). */
export const RESYNC_LABEL = 'Resincronizar';
export const RESYNC_NOTE =
  'Al resincronizar, tu rango puede cambiar un escalón y pueden llegar partidas nuevas.';

/** Verificación con Steam (spec 013). Los avisos son literales de RF-4 y RF-5 (RF-20). */
export const STEAM_VERIFY_LABEL = 'Verificar con Steam';
export const STEAM_VERIFYING_TEXT = 'Verificando con Steam…';
/** RF-21: en modo simulado el botón se ve desactivado con este texto. */
export const STEAM_MOCK_DISABLED_TEXT = 'No disponible en modo de demostración';
/** RF-25: texto junto a «Resincronizar» de una cuenta verificada con Steam. */
export const STEAM_RESYNC_NOTE =
  'Al resincronizar, se vuelven a leer tus datos de Steam. Puedes hacerlo cada 5 minutos.';
/** RF-12: cuenta verificada que aún no tiene datos de perfil (se obtienen resincronizando). */
export const STEAM_NO_PROFILE_TEXT = 'Aún no tenemos tus datos de Steam; resincroniza para obtenerlos.';
export const STEAM_NOTICES = {
  verified: 'cuenta de Steam verificada',
  cancelled: 'verificación con Steam cancelada',
} as const;

/** RF-21 (spec 015): nota bajo «Verificar con Steam» sobre de dónde sale el rango Premier. */
export const LEETIFY_PRIVACY_TEXT = 'Tu rango Premier se obtiene de Leetify con tu SteamID64';

/** Verificación con Riot Games (spec 014, RF-2, RF-7, RF-13, RF-27, RF-39 a RF-42, RF-53, RF-54). */
export const RIOT_VERIFY_LABEL = 'Verificar con Riot Games';
/** RF-42: en modo simulado el botón se ve desactivado con este texto. */
export const RIOT_MOCK_DISABLED_TEXT = 'No disponible en modo de demostración';
/** RF-41: texto junto a «Resincronizar» de una cuenta de LoL verificada con Riot Games. */
export const RIOT_RESYNC_NOTE =
  'Al resincronizar, se vuelven a leer tus datos de Riot Games. Puedes hacerlo cada 5 minutos.';
/** RF-27: etiqueta de cada bloque cuya lectura falló al verificar con Riot Games. */
export const RIOT_PENDING_LABEL = 'Datos pendientes de Riot Games';
/** RF-13: etiqueta de una cuenta de LoL verificada que no tiene rango Solo/Dúo vigente. */
export const RIOT_UNRANKED_LABEL = 'sin clasificar';
/** RF-7: aviso en el perfil al completar la verificación de Riot sin datos pendientes. */
export const RIOT_VERIFIED_NOTICE = 'Cuenta de Riot verificada';
/** RF-53: aviso tras una resincronización parcial de Riot Games. */
export const RIOT_PARTIAL_SYNC_NOTICE =
  'No pudimos actualizar algunos de tus datos de Riot Games. Resincroniza más tarde para verlos.';
/** RF-2: pasos fijos de la pantalla del desafío para cambiar el ícono en el cliente de LoL. */
export const RIOT_CHALLENGE_STEPS = [
  'Abre tu Perfil en el cliente de LoL',
  'Haz clic en tu ícono',
  'Elige el ícono indicado y guarda',
] as const;
export const RIOT_CONFIRM_BUTTON = 'Ya puse el ícono';
export const RIOT_RETRY_CHALLENGE_BUTTON = 'Pedir otro desafío';
export const RIOT_BACK_BUTTON = 'Volver';
export const RIOT_CHALLENGE_EXPIRED_TITLE = 'El desafío venció';
/** RF-2: respaldo textual cuando la imagen del ícono asignado no carga desde Data Dragon. */
export const riotIconFallbackText = (id: number): string => `Ícono n.º ${id}`;

/** Sustituye a las promesas de relectura sin intervención del usuario (RF-26). */
export const REREAD_TEXT = 'El rango se vuelve a leer al pulsar "Resincronizar".';

/** Motivos por los que "Proponer" queda deshabilitado (RF-29). */
export const PROPOSAL_BLOCK_REASONS = {
  noOwnHours: 'No has marcado tus horas',
  noTheirHours: 'Este jugador no ha marcado horas',
  noCommon: 'No tienen horas en común',
  outsideAgenda: 'Sus horas en común quedan fuera del horario de la agenda (12:00 a 01:00)',
} as const;

/* ---------- Ficha de jugador (spec 008, plan 4.6) ---------- */

/** Usuario de la ficha con 400 o 404 (RF-9) y su enlace. */
export const PLAYER_NOT_FOUND_TEXT = 'Este jugador no existe';
export const GO_TO_MATCHES_LABEL = 'Ir a coincidencias';

/** Jugador sin cuentas: estado vacío de la sección de juegos y motivo 1 (RF-10, RF-12). */
export const PLAYER_NO_GAMES_TEXT = 'Este jugador no ha vinculado ningún juego';

/** Motivo 2 de RF-12 (P27). `game` es el nombre corto del juego (P21). */
export const linkAccountToProposeText = (game: string) =>
  `Vincula tu cuenta de ${game} para proponer una sesión`;

/** RF-13 (P27): en lugar de la distancia. `game` es el nombre corto del juego (P21). */
export const linkAccountForDistanceText = (game: string) =>
  `Vincula tu cuenta de ${game} para ver la distancia de rango`;

/** Nota de RF-22 cuando las zonas horarias son distintas (P11, P15). */
export const ZONES_DIFFER_NOTE =
  'Las horas se comparan tal como cada uno las marcó, sin convertir zonas horarias';

/** "Proponer sesión" y los textos de RF-23. */
export const PROPOSE_SESSION_LABEL = 'Proponer sesión';
export const PROPOSE_LOADING_TEXT = 'Cargando los datos para proponer una sesión…';
export const PROPOSE_FAILED_TEXT = 'No se pudieron cargar los datos para proponer una sesión.';

/** Lista de tramos en común vacía, igual que la fila de coincidencias (RF-6; P59, P61). */
export const NO_SHARED_HOURS_TEXT = 'Sin horas en común esta semana.';

/*
 * Títulos, etiquetas y unidades de la ficha, del panel de juego que comparte con el perfil y de
 * los mismos textos en el perfil, coincidencias, la grilla de horas y la portada (D10-3, P66,
 * P67; plan 4.6, Preguntas 11 a 13).
 */

/** Sección de juegos de la ficha: título y nombre accesible de sus pestañas (RF-4). */
export const PLAYER_GAMES_TITLE = 'Juegos';
export const PLAYER_GAMES_TABS_LABEL = 'Juegos del jugador';

/** Bloque de cruce de la ficha y sus dos apartados (RF-6). */
export const PLAYER_CROSS_TITLE = 'Cruce con tu perfil';
export const RANK_DISTANCE_TITLE = 'Distancia de rango';

/** Apartado de la ficha, leyenda de la grilla con comparación y etiqueta de la portada. */
export const SHARED_HOURS_TITLE = 'Horas en común';

/** Unidad del total de horas en común (ficha y fila de coincidencias), para `pluralize`. */
export const HOUR_UNIT = { one: 'hora', other: 'horas' } as const;

/** Texto tras el total de horas en común de la ficha. */
export const SHARED_HOURS_SUFFIX = 'en común';

/** Alta en el encabezado de la ficha y del perfil (RF-3): "se inscribió hace …". */
export const JOINED_TEXT = 'se inscribió';

/** Panel de un juego (ficha y perfil; RF-4, RF-17). */
export const SCALE_POSITION_LABEL = 'Posición en la escala del juego';
export const READINGS_UNIT = { one: 'lectura registrada', other: 'lecturas registradas' } as const;
export const FIRST_READING_LABEL = 'Primera lectura:';
export const RECENT_MATCHES_TITLE = 'Últimas partidas';
export const WIN_RATE_SUFFIX = 'ganadas';

/** Pestañas de las partidas de LoL por modo (spec 020, RF-5, RF-11). */
export const MATCH_MODE_TABS_LABEL = 'Modo de partida';
export const MATCH_MODE_LABELS = {
  all: 'Todas',
  solo: 'Solo/Dúo',
  flex: 'Flex',
  normal: 'Normales',
  aram: 'ARAM',
  other: 'Otros',
} as const;

/** Partidas de CS2 desde Leetify (spec 019, RF-5, RF-7, RF-8, RF-10). */
export const LEETIFY_MATCHES_LABEL = 'Datos de Leetify';
export const LEETIFY_MATCHES_LOADING = 'Cargando partidas de Leetify…';
export const LEETIFY_MATCHES_EMPTY = 'No hay partidas disponibles en Leetify';

/** Distancia de rango en la ficha y en la fila de coincidencias (RF-6; spec 024, RF-3). */
export const rankDistanceText = (gameId: GameId, distance: number, lpOnly = false) => {
  const game = GAMES[gameId];
  if (game.scale.distance !== 'points') return `Δ ${distance} pts`;
  const unit = game.pointsLabel;
  // Spec 024 (RF-3): en LoL, divisiones y LP; entre dos jugadores del tramo superior, solo LP.
  const divisions = lpOnly ? 0 : Math.floor(distance / 100);
  const lp = distance - divisions * 100;
  if (divisions === 0) return `Δ ${lp} ${unit}`;
  return lp === 0 ? `Δ ${divisions} div.` : `Δ ${divisions} div. ${lp} ${unit}`;
};

/** Cancelar una sesión (spec 009, RF-23). */
export const CANCEL_SESSION_LABEL = 'Cancelar sesión';
export const CANCEL_DIALOG_TITLE = '¿Cancelar esta sesión?';
export const CANCEL_DIALOG_BODY =
  'Se borrará para todos los participantes y no se puede deshacer.';
export const CANCEL_DIALOG_CONFIRM = 'Sí, cancelar sesión';
export const CANCEL_DIALOG_BACK = 'Volver';

/**
 * Ventana de desvincular una cuenta (spec 017, RF-23): el texto de la confirmación de hoy, partido en el título
 * (`unlinkDialogTitle`, «¿Desvincular <identificador>?») y este mensaje, sin cambiar ninguna palabra.
 */
export const UNLINK_DIALOG_BODY = 'Dejarás de aparecer en las coincidencias de ese juego.';
export const UNLINK_DIALOG_CONFIRM = 'Desvincular';
export const UNLINK_DIALOG_BACK = 'Volver';

/** Detalle de una sesión (spec 009, RF-3, RF-12). */
export const SESSION_DETAIL_TITLE = 'Detalle de sesión';
export const SESSION_GONE_TITLE = 'Esta sesión no existe';
export const SESSION_GONE_TEXT = 'Puede que se haya cancelado.';
export const GO_TO_SCHEDULE_LABEL = 'Ir a la agenda';
export const SESSION_YOU_HOST_TEXT = 'La organizas';
export const SESSION_YOU_IN_TEXT = 'Estás dentro';
export const SESSION_HOST_TAG = 'organiza';
export const SESSION_OPEN_SLOT_TEXT = 'cupo libre';
export const SESSION_FULL_TEXT = 'Cupos llenos';
export const sessionOccupancyText = (taken: number, total: number): string =>
  `${taken}/${total} jugadores`;

/** Acciones sobre una sesión (spec 009, RF-9, RF-10). */
export const JOIN_SESSION_LABEL = 'Unirme';
export const LEAVE_SESSION_LABEL = 'Salir';
export const NO_SLOTS_LABEL = 'Sin cupos';

/** Edición de una sesión (spec 009, RF-5, RF-6, RF-7). */
export const EDIT_SESSION_LABEL = 'Editar sesión';
export const SAVE_CHANGES_LABEL = 'Guardar cambios';
export const DISCARD_LABEL = 'Descartar';
export const SAVED_NOTICE_TEXT = 'Cambios guardados.';

/** Enlace de cada tarjeta de la agenda al detalle (spec 009, RF-2). */
export const VIEW_DETAIL_LABEL = 'Ver detalle';
export const viewDetailLabel = (title: string): string => `Ver detalle de ${title}`;
