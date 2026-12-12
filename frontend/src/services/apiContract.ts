import type {
  Credentials,
  GameAccount,
  GameId,
  LeetifyMatches,
  LoginResult,
  MatchCandidate,
  MatchFilters,
  MatchRecord,
  MfaStatus,
  PlaySession,
  PublicUser,
  RecoverAccountPayload,
  RegisterPayload,
  RiotChallenge,
  RiotConfirmResult,
  SyncAccountResult,
  TimeBlock,
  User,
  WeekDay,
  FriendLists,
  StatsVisibility,
} from '@/domain/types';

export interface LinkAccountPayload {
  gameId: GameId;
  handle: string;
  region: string;
}

/** Datos para pedir un desafío de verificación con Riot Games (spec 014, RF-1). */
export interface CreateRiotChallengePayload {
  riotId: string;
  region: string;
}

export interface CreateSessionPayload {
  gameId: GameId;
  title: string;
  notes: string;
  day: WeekDay;
  startHour: number;
  durationHours: number;
  slots: number;
}

/** Los seis campos que edita la sesión (spec 009, D-16). */
export type SessionEditFields = Pick<
  CreateSessionPayload,
  'title' | 'notes' | 'day' | 'startHour' | 'durationHours' | 'slots'
>;

/** Edición parcial de la 006 (RF-7): el formulario envía siempre los seis campos. */
export type SessionEditPayload = Partial<SessionEditFields>;

export interface UpdateProfilePayload {
  displayName?: string;
  bio?: string;
  timezone?: string;
  avatarColor?: string;
}

/** Resumen que alimenta la vista de perfil para un juego concreto. */
export interface GameProfileSummary {
  account: GameAccount;
  /** Spec 026 (RF-10): las estadísticas son solo para amigos y quien consulta no lo es. */
  statsRestricted?: true;
  /**
   * Las 8 primeras partidas guardadas; en una cuenta de LoL con datos de Riot, todas las guardadas (hasta 20), cada
   * una con su `mode` (spec 020, RF-12; plan, §5).
   */
  recentMatches: MatchRecord[];
  /**
   * Ausente cuando las partidas las entrega Leetify (spec 019, RF-4). En LoL con datos de Riot es solo el de las 8
   * últimas de Solo/Dúo, o `null` si no hay ninguna (spec 020, RF-12).
   */
  winRate?: number | null;
  /** Variación del rango normalizado en los últimos 30 días. */
  trend: number;
}

/**
 * Resultado de completar la verificación con Steam (spec 013, RF-4, RF-5). Los demás desenlaces
 * (RF-6, RF-8, RF-9) llegan como error con el texto del servidor. `notice` es el aviso de que
 * Leetify no respondió al verificar (spec 015, RF-15).
 */
export type SteamCompleteResult =
  | { outcome: 'verified'; account: GameAccount; notice?: string }
  | { outcome: 'cancelled' };

/**
 * Contrato que la interfaz consume. Existen dos implementaciones
 * intercambiables —el backend simulado en memoria y el cliente HTTP contra
 * Express— y la aplicación elige una u otra según la configuración. Cualquier
 * endpoint nuevo se declara primero aquí.
 */
export interface ApiContract {
  auth: {
    /**
     * Inicia sesión y guarda el comprobante anti-CSRF; devuelve al usuario. Con segundo factor no
     * abre sesión: devuelve el desafío del segundo paso (spec 022, RF-3).
     */
    login(credentials: Credentials): Promise<LoginResult>;
    /** `POST /api/auth/mfa`: segundo paso, con código de la aplicación o de respaldo. */
    verifyMfa(challenge: string, code: string): Promise<User>;
    /** `POST /api/auth/recover`: correo y contraseña nuevos con un código de respaldo (RF-12). */
    recover(payload: RecoverAccountPayload): Promise<void>;
    /** Crea la cuenta; no abre sesión (spec 002). */
    register(payload: RegisterPayload): Promise<User>;
    /** Consulta la sesión vigente; `null` solo si el servidor responde 401. */
    me(): Promise<User | null>;
    logout(): Promise<void>;
  };
  /** Verificación del correo (spec 021): `/api/email`. */
  email: {
    /** `GET /api/email`: ¿la instancia puede enviar correos? (RF-13). */
    status(): Promise<{ available: boolean }>;
    /** `POST /api/email/verification`: reenvía el enlace al usuario de la sesión (RF-5). */
    resendVerification(): Promise<void>;
    /** `POST /api/email/verification/confirm`: usa el enlace; no exige sesión (RF-2). */
    confirm(token: string): Promise<void>;
    /** `POST /api/email/change`: envía el enlace al correo nuevo (spec 022, RF-8). */
    change(email: string, password: string, code: string): Promise<{ message: string }>;
    /** `POST /api/email/change/confirm`: aplica el cambio; no exige sesión (RF-9). */
    confirmChange(token: string): Promise<void>;
  };
  /** Segundo factor (spec 022): `/api/mfa`. */
  mfa: {
    status(): Promise<MfaStatus>;
    setup(password: string): Promise<{ secret: string; uri: string }>;
    enable(code: string): Promise<{ backupCodes: string[] }>;
    disable(password: string, code: string): Promise<void>;
    regenerateCodes(password: string, code: string): Promise<{ backupCodes: string[] }>;
  };
  /** Recuperación de contraseña (spec 021): `/api/password`, sin sesión. */
  password: {
    /** `POST /api/password/forgot` (RF-7). */
    forgot(email: string): Promise<void>;
    /** `POST /api/password/reset` (RF-9). */
    reset(token: string, password: string): Promise<void>;
    /** `POST /api/password/change`: con sesión; `code` solo con segundo factor (spec 027). */
    change(currentPassword: string, newPassword: string, code: string): Promise<void>;
  };
  /** Amistades (spec 026): `/api/friends`; cada operación devuelve las listas al día. */
  friends: {
    list(): Promise<FriendLists>;
    send(userId: string): Promise<FriendLists>;
    accept(requestId: string): Promise<FriendLists>;
    /** Rechaza la recibida o cancela la enviada (RF-3). */
    removeRequest(requestId: string): Promise<FriendLists>;
    remove(userId: string): Promise<FriendLists>;
  };
  profile: {
    /** `PUT /api/accounts/:id/visibility` (spec 026, RF-8). */
    setVisibility(accountId: string, visibility: StatsVisibility): Promise<GameAccount>;
    updateProfile(payload: UpdateProfilePayload): Promise<User>;
    /** `PUT /api/users/me/username` (spec 027, RF-4). */
    changeUsername(username: string): Promise<User>;
    getAccounts(): Promise<GameAccount[]>;
    linkAccount(payload: LinkAccountPayload): Promise<GameAccount>;
    unlinkAccount(accountId: string): Promise<void>;
    /** Fuerza una relectura del rango desde la fuente externa del juego. */
    syncAccount(accountId: string): Promise<SyncAccountResult>;
    getAvailability(): Promise<TimeBlock[]>;
    /** Horas marcadas por otro jugador; las usa "Proponer" (plan 3.11, R-6). */
    getAvailabilityOf(userId: string): Promise<TimeBlock[]>;
    saveAvailability(blocks: TimeBlock[]): Promise<TimeBlock[]>;
    getGameSummary(gameId: GameId): Promise<GameProfileSummary>;
  };
  /**
   * Lecturas de otro jugador (spec 008, plan 4.5). `userId` admite `me`; los datos de otro
   * jugador llegan sin correo (el propio, con él).
   */
  users: {
    /** `GET /api/users/:id`. */
    get(userId: string): Promise<PublicUser>;
    /** `GET /api/accounts?user=:id`; usuario inexistente → `[]`. */
    listAccounts(userId: string): Promise<GameAccount[]>;
    /** `GET /api/users/:id/games/:gameId`. */
    getGameSummary(userId: string, gameId: GameId): Promise<GameProfileSummary>;
    /**
     * `GET /api/users/:id/games/:gameId/leetify-matches` (spec 019, RF-1): partidas de CS2 pedidas
     * en vivo a Leetify. `userId` admite `me`.
     */
    getLeetifyMatches(userId: string, gameId: GameId): Promise<LeetifyMatches>;
  };
  /** Verificación de la cuenta de CS2 con Steam (spec 013): `/api/steam`. */
  steam: {
    /** `GET /api/steam`: ¿la instancia tiene Steam configurado? (RF-22). */
    status(): Promise<{ available: boolean }>;
    /** `POST /api/steam/start`: abre el intento y devuelve la página de inicio de sesión de Steam (RF-1). */
    start(): Promise<{ url: string }>;
    /** `POST /api/steam/complete`: completa la verificación con lo que trajo la dirección de vuelta (RF-4). */
    complete(query: Record<string, string>): Promise<SteamCompleteResult>;
    /**
     * Vuelta de Steam **sin sesión** (RF-7, D11): pide al servidor que descarte el intento de ese
     * token (`POST /api/steam/complete` con solo `{ attempt }`). Nunca rechaza ni avisa de sesión
     * vencida: su resultado no cambia lo que se muestra.
     */
    abandon(attempt: string): Promise<void>;
  };
  /** Verificación de la cuenta de LoL con Riot Games (spec 014): `/api/riot`. */
  riot: {
    /** `GET /api/riot`: ¿la instancia tiene Riot Games configurado? (RF-38). */
    status(): Promise<{ available: boolean }>;
    /** `GET /api/riot/challenges/current`: recupera el desafío abierto del usuario o `null` (RF-45). */
    currentChallenge(): Promise<RiotChallenge | null>;
    /** `POST /api/riot/challenges`: crea un desafío con ícono de inicio (RF-1). */
    createChallenge(payload: CreateRiotChallengePayload): Promise<RiotChallenge>;
    /** `POST /api/riot/challenges/:id/confirm`: comprueba el ícono y verifica la cuenta (RF-7, RF-27). */
    confirmChallenge(challengeId: string): Promise<RiotConfirmResult>;
  };
  matches: {
    list(filters: MatchFilters): Promise<MatchCandidate[]>;
  };
  sessions: {
    list(gameId: GameId | 'all'): Promise<PlaySession[]>;
    create(payload: CreateSessionPayload): Promise<PlaySession>;
    /** `GET /api/sessions/:id`. */
    get(sessionId: string): Promise<PlaySession>;
    /** `PUT /api/sessions/:id`: edición parcial; solo quien organiza. */
    update(sessionId: string, payload: SessionEditPayload): Promise<PlaySession>;
    join(sessionId: string): Promise<PlaySession>;
    leave(sessionId: string): Promise<PlaySession>;
    cancel(sessionId: string): Promise<void>;
  };
}
