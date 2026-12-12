import type {
  Credentials,
  GameAccount,
  GameId,
  LeetifyMatches,
  LoginResult,
  MfaStatus,
  RecoverAccountPayload,
  MatchCandidate,
  PlaySession,
  PublicUser,
  RegisterPayload,
  RiotChallenge,
  RiotConfirmResult,
  SyncAccountResult,
  TimeBlock,
  User,
  FriendLists,
  StatsVisibility,
} from '@/domain/types';
import { BAD_CREDENTIALS_TEXT, NO_MESSAGE_TEXT, RESTART_LOGIN_TEXT } from '@/shared/utils/copy';
import type {
  ApiContract,
  CreateRiotChallengePayload,
  CreateSessionPayload,
  GameProfileSummary,
  LinkAccountPayload,
  SessionEditPayload,
  SteamCompleteResult,
  UpdateProfilePayload,
} from '../apiContract';
import { saveCsrf } from './csrfStorage';
import { ApiError, CSRF_HEADER, request, requestWithHeaders } from './httpClient';

/**
 * Plazo en ms para operaciones que consultan a Riot Games (spec 014, RNF-7, P14-11):
 * el servidor corta a los 60 s, así que 65 s garantiza recibir la respuesta (incluido el 503).
 */
const RIOT_REQUEST_TIMEOUT_MS = 65_000;

/**
 * Implementación del contrato contra el servidor Express (plan, sección 4).
 *
 * La sesión viaja en una cookie `HttpOnly` que el código de la página nunca ve;
 * lo único que la interfaz guarda es el comprobante anti-CSRF que el servidor
 * entrega en la cabecera de la respuesta del inicio de sesión (RF-2, RF-3).
 */
/** Guarda el comprobante de una sesión recién abierta. */
function keepCsrf(headers: Pick<Headers, 'get'>): void {
  const csrf = headers.get(CSRF_HEADER);
  if (csrf === null || csrf === '') {
    // Sin comprobante la cookie no serviría: se trata como error sin mensaje (plan 3.2).
    throw new ApiError(NO_MESSAGE_TEXT, 200, undefined, false);
  }
  saveCsrf(csrf);
}

export const httpApi: ApiContract = {
  auth: {
    async login(credentials: Credentials): Promise<LoginResult> {
      const { body, headers } = await requestWithHeaders<LoginResult>('/auth/login', {
        method: 'POST',
        body: credentials,
        protectedCall: false,
        unauthorizedMessage: BAD_CREDENTIALS_TEXT,
      });
      // Con segundo factor todavía no hay sesión ni comprobante (spec 022, RF-3).
      if (!('mfaRequired' in body)) keepCsrf(headers);
      return body;
    },

    async verifyMfa(challenge: string, code: string): Promise<User> {
      const { body, headers } = await requestWithHeaders<User>('/auth/mfa', {
        method: 'POST',
        body: { challenge, code },
        protectedCall: false,
        unauthorizedMessage: RESTART_LOGIN_TEXT,
      });
      keepCsrf(headers);
      return body;
    },

    async recover(payload: RecoverAccountPayload): Promise<void> {
      await request<unknown>('/auth/recover', { method: 'POST', body: payload, protectedCall: false });
    },

    register: (payload: RegisterPayload) =>
      request<User>('/users', { method: 'POST', body: payload, protectedCall: false }),

    async me(): Promise<User | null> {
      try {
        return await request<User>('/auth/me', { protectedCall: false });
      } catch (error) {
        // Solo el 401 significa "sin sesión"; cualquier otro fallo lo decide el proveedor (RF-5).
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },

    async logout(): Promise<void> {
      await request<unknown>('/auth/logout', { method: 'POST', protectedCall: false });
    },
  },

  email: {
    status: () => request<{ available: boolean }>('/email', { protectedCall: false }),
    async resendVerification(): Promise<void> {
      await request<unknown>('/email/verification', { method: 'POST' });
    },
    async confirm(token: string): Promise<void> {
      await request<unknown>('/email/verification/confirm', {
        method: 'POST',
        body: { token },
        protectedCall: false,
      });
    },
    change: (email: string, password: string, code: string) =>
      request<{ message: string }>('/email/change', { method: 'POST', body: { email, password, code } }),
    async confirmChange(token: string): Promise<void> {
      await request<unknown>('/email/change/confirm', {
        method: 'POST',
        body: { token },
        protectedCall: false,
      });
    },
  },

  mfa: {
    status: () => request<MfaStatus>('/mfa'),
    setup: (password: string) =>
      request<{ secret: string; uri: string }>('/mfa/setup', { method: 'POST', body: { password } }),
    enable: (code: string) =>
      request<{ backupCodes: string[] }>('/mfa/enable', { method: 'POST', body: { code } }),
    async disable(password: string, code: string): Promise<void> {
      await request<unknown>('/mfa/disable', { method: 'POST', body: { password, code } });
    },
    regenerateCodes: (password: string, code: string) =>
      request<{ backupCodes: string[] }>('/mfa/backup-codes', { method: 'POST', body: { password, code } }),
  },

  password: {
    async forgot(email: string): Promise<void> {
      await request<unknown>('/password/forgot', {
        method: 'POST',
        body: { email },
        protectedCall: false,
      });
    },
    async reset(token: string, password: string): Promise<void> {
      await request<unknown>('/password/reset', {
        method: 'POST',
        body: { token, password },
        protectedCall: false,
      });
    },
    async change(currentPassword: string, newPassword: string, code: string): Promise<void> {
      await request<unknown>('/password/change', { method: 'POST', body: { currentPassword, newPassword, code } });
    },
  },

  friends: {
    list: () => request<FriendLists>('/friends'),
    send: (userId: string) => request<FriendLists>('/friends/requests', { method: 'POST', body: { userId } }),
    accept: (requestId: string) =>
      request<FriendLists>(`/friends/requests/${encodeURIComponent(requestId)}/accept`, { method: 'POST' }),
    removeRequest: (requestId: string) =>
      request<FriendLists>(`/friends/requests/${encodeURIComponent(requestId)}`, { method: 'DELETE' }),
    remove: (userId: string) =>
      request<FriendLists>(`/friends/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  },

  profile: {
    setVisibility: (accountId: string, visibility: StatsVisibility) =>
      request<GameAccount>(`/accounts/${encodeURIComponent(accountId)}/visibility`, {
        method: 'PUT',
        body: { visibility },
      }),

    changeUsername: (username: string) =>
      request<User>('/users/me/username', { method: 'PUT', body: { username } }),

    updateProfile: (payload: UpdateProfilePayload) =>
      request<User>('/users/me', { method: 'PATCH', body: payload }),

    getAccounts: () => request<GameAccount[]>('/accounts', { query: { user: 'me' } }),

    linkAccount: (payload: LinkAccountPayload) =>
      request<GameAccount>('/accounts', { method: 'POST', body: payload }),

    unlinkAccount: (accountId: string) =>
      request<void>(`/accounts/${encodeURIComponent(accountId)}`, { method: 'DELETE' }),

    syncAccount: (accountId: string) =>
      request<SyncAccountResult>(`/accounts/${encodeURIComponent(accountId)}/sync`, {
        method: 'POST',
        timeoutMs: RIOT_REQUEST_TIMEOUT_MS,
      }),

    getAvailability: () => request<TimeBlock[]>('/users/me/availability'),

    getAvailabilityOf: (userId: string) =>
      request<TimeBlock[]>(`/users/${encodeURIComponent(userId)}/availability`),

    saveAvailability: (blocks: TimeBlock[]) =>
      request<TimeBlock[]>('/users/me/availability', { method: 'PUT', body: { blocks } }),

    getGameSummary: (gameId: GameId) =>
      request<GameProfileSummary>(`/users/me/games/${encodeURIComponent(gameId)}`),
  },

  users: {
    get: (userId: string) => request<PublicUser>(`/users/${encodeURIComponent(userId)}`),

    // `user` va por la opción `query`, que lo codifica con `URLSearchParams`.
    listAccounts: (userId: string) => request<GameAccount[]>('/accounts', { query: { user: userId } }),

    getGameSummary: (userId: string, gameId: GameId) =>
      request<GameProfileSummary>(
        `/users/${encodeURIComponent(userId)}/games/${encodeURIComponent(gameId)}`,
      ),

    // Spec 019 (RF-1): partidas de CS2 pedidas en vivo a Leetify a través del servidor.
    getLeetifyMatches: (userId: string, gameId: GameId) =>
      request<LeetifyMatches>(
        `/users/${encodeURIComponent(userId)}/games/${encodeURIComponent(gameId)}/leetify-matches`,
      ),
  },

  steam: {
    status: () => request<{ available: boolean }>('/steam'),

    start: () => request<{ url: string }>('/steam/start', { method: 'POST' }),

    // El servidor recibe lo que trajo la dirección de vuelta; el comprobante anti-CSRF y la cookie
    // viajan como en cualquier operación protegida (spec 013, D3, RNF-6).
    complete: (query: Record<string, string>) =>
      request<SteamCompleteResult>('/steam/complete', { method: 'POST', body: { query } }),

    // RF-7, D11: sin sesión el servidor responde 401 tras descartar el intento. Va como operación
    // pública (`protectedCall: false`) para que ese 401 no cuente como sesión vencida y no recuerde
    // esta dirección. Solo viaja el token: si hubiera sesión, sería una cancelación (RF-5), nunca
    // una verificación.
    abandon: async (attempt: string) => {
      try {
        await request<unknown>('/steam/complete', {
          method: 'POST',
          body: { query: { attempt } },
          protectedCall: false,
        });
      } catch {
        // 401 esperado; cualquier otro fallo tampoco cambia lo que se muestra.
      }
    },
  },

  riot: {
    status: () => request<{ available: boolean }>('/riot'),

    async currentChallenge(): Promise<RiotChallenge | null> {
      const { challenge } = await request<{ challenge: RiotChallenge | null }>(
        '/riot/challenges/current',
      );
      return challenge;
    },

    createChallenge: (payload: CreateRiotChallengePayload) =>
      request<RiotChallenge>('/riot/challenges', {
        method: 'POST',
        body: payload,
        timeoutMs: RIOT_REQUEST_TIMEOUT_MS,
      }),

    confirmChallenge: (challengeId: string) =>
      request<RiotConfirmResult>(
        `/riot/challenges/${encodeURIComponent(challengeId)}/confirm`,
        {
          method: 'POST',
          timeoutMs: RIOT_REQUEST_TIMEOUT_MS,
        },
      ),
  },

  matches: {
    // Los cuatro filtros se envían siempre, aunque valgan lo mismo que el valor por
    // defecto del servidor; la búsqueda vacía se omite.
    list: (filters) =>
      request<MatchCandidate[]>('/matches', {
        query: {
          game: filters.gameId,
          maxRankDistance: filters.maxRankDistance,
          minSharedHours: filters.minSharedHours,
          onlyVerified: filters.onlyVerified,
          search: filters.search || undefined,
        },
      }),
  },

  sessions: {
    list: (gameId: GameId | 'all') =>
      request<PlaySession[]>('/sessions', { query: { game: gameId } }),

    create: (payload: CreateSessionPayload) =>
      request<PlaySession>('/sessions', { method: 'POST', body: payload }),

    get: (sessionId: string) =>
      request<PlaySession>(`/sessions/${encodeURIComponent(sessionId)}`),

    update: (sessionId: string, payload: SessionEditPayload) =>
      request<PlaySession>(`/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'PUT',
        body: payload,
      }),

    join: (sessionId: string) =>
      request<PlaySession>(`/sessions/${encodeURIComponent(sessionId)}/join`, { method: 'POST' }),

    leave: (sessionId: string) =>
      request<PlaySession>(`/sessions/${encodeURIComponent(sessionId)}/leave`, { method: 'POST' }),

    cancel: (sessionId: string) =>
      request<void>(`/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }),
  },
};
