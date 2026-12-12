// Registro: `POST /api/users` (plan §3.5). RF-1..RF-7, RF-16, RF-19, RF-20, RF-21, RF-26.
// - Público (RF-26) y sin sesión: no lee ni escribe cookies ni la cabecera X-CSRF-Token,
//   así que la sesión que el navegador ya tuviera queda igual (RF-20).
// - Los campos del usuario se pasan uno a uno: lo demás del cuerpo se ignora (RF-16) y el
//   color, la biografía y la zona horaria quedan con sus valores por defecto (RF-1).
// - Duplicados: comprobación previa con el correo por delante (RF-3); si dos registros
//   chocan a la vez, el E11000 se traduce repitiendo la misma consulta (RF-21, D7).
//
// Spec 003 (plan §3.1–§3.3): el resto de rutas pasa por la guardia (sesión y segmento
// decodificable, D2), montada después del registro y antes de las rutas `/:id`.
// - `GET /` listado (RF-2, RF-4, RNF-2) y `GET /:id` obtener (RF-3..RF-6, RF-20, RNF-2).
// - `PATCH /:id` actualizar el propio perfil (§3.4: RF-7..RF-10, RF-15..RF-19, RF-21,
//   RF-22, RNF-1): una sola escritura atómica sobre el usuario de la sesión (D4, D9).
// - `GET /:id/availability` leer (§3.6: RF-12, RF-20) y `PUT /:id/availability` reemplazar
//   la propia (§3.7: RF-10, RF-13, RF-14, RF-18, RF-22, RNF-1).
// - `DELETE /:id` eliminar la propia cuenta (§3.5: RF-10, RF-11, RF-22): un único
//   `deleteOne` del usuario de la sesión, que se lleva su disponibilidad (D1), y el borrado
//   de la cookie con los mismos atributos que la emisión (D8 de la 002); desde la spec 004
//   va dentro de la cascada de cuentas (ver abajo).
//
// Spec 004 (plan, secciones 6 y 8; T9): RF-12, RF-13, RF-14, RF-29, RF-37, RF-39, RF-44.
// - `GET /:id/games/:gameId` resumen por juego. La guardia usa `withUser` también para esta
//   ruta (401 "token inválido" con la credencial de un usuario eliminado, RF-44).
// - `DELETE /:id` borra también las cuentas de juego del usuario con una cascada ordenada
//   (T10, plan 6.8, P-20): cuentas (C1), usuario (C2) y barrido de cuentas en `finally`
//   (C3). El usuario es lo último que desaparece: tras un 500 solo valen el estado (1) (el
//   usuario sigue, con las cuentas que queden) o el (2) (ni usuario ni cuentas suyas).
//
// Spec 006 (plan, sección 6; T9): RF-16, RF-18. `DELETE /:id` agrega C4 tras C3: borra las
// sesiones que organiza el usuario y lo quita de las demás (`removeUserFromSessions`).
import { Router } from "express";
import mongoose from "mongoose";
import { User, toOwnUserJson, toPublicUserJson } from "../models/user.ts";
import type { OwnUserJson, PublicUserJson, UserDocument } from "../models/user.ts";
import { MESSAGES, usernameKey, validateRegistration, validateUsername } from "../services/credentials.ts";
import { hashPassword } from "../services/passwords.ts";
import { validateAvailability } from "../services/availability.ts";
import { validateProfileUpdate } from "../services/profile.ts";
import { SESSION_COOKIE, SESSION_MESSAGES, sessionCookieOptions } from "../services/sessionToken.ts";
import { USER_TARGET_MESSAGES, resolveUserTarget } from "../services/userTarget.ts";
import { ACCOUNT_ERRORS } from "../domain/accountRules.ts";
import { recentMatches, soloWinRate, trend, winRate } from "../domain/accountState.ts";
import type { AccountMatch } from "../domain/accountState.ts";
import { GAMES, isGameId } from "../domain/games.ts";
import { sendVerification } from "../services/emailDelivery.ts";
import { deleteTokens } from "../services/emailTokens.ts";
import type { MailIntegration } from "./email.ts";
import { LEETIFY_MATCH_ERRORS } from "../domain/leetify.ts";
import { blockOrigins } from "../domain/sources.ts";
import type { LeetifyClient } from "../services/leetifyClient.ts";
import { SOURCE_TIMEOUT_MS, readMatchesWithTimeout } from "../services/realSources.ts";
import { hasMatchModes, storedMode } from "../domain/matchMode.ts";
import { GameAccount, toGameAccountJson } from "../models/gameAccount.ts";
import type { GameAccountDocument } from "../models/gameAccount.ts";
import { PlaySession } from "../models/playSession.ts";
import { RiotChallenge } from "../models/riotChallenge.ts";
import { SteamAttempt } from "../models/steamAttempt.ts";
import { removeUserFromSessions } from "../services/sessionWrites.ts";
import { clock } from "../utils/clock.ts";
import type { NodeEnv } from "../utils/config.ts";
import { createUserRoutesGuard, createWithUser } from "../utils/middleware.ts";
import { restrictAccount } from "../domain/friendship.ts";
import { deleteFriendships, seesStats } from "../services/friendships.ts";

export interface UsersRouterOptions {
  jwtSecret: string;
  nodeEnv: NodeEnv; // atributos de la cookie al eliminar la cuenta (RF-11)
  now: () => number; // segundos Unix
  /** Spec 019: cliente de Leetify para las partidas. Sin él, toda lectura es un fallo, sin red. */
  leetify?: LeetifyClient | undefined;
  /** Plazo de la lectura de partidas; por defecto 8 s (spec 015, RNF-4). */
  leetifyTimeoutMs?: number | undefined;
  /** Spec 021: envío de correo. Sin él, el registro no envía nada (RF-13). */
  mail?: MailIntegration | undefined;
}

type DuplicateMessage = typeof MESSAGES.emailTaken | typeof MESSAGES.usernameTaken;

// RF-3: si se repiten los dos, el del correo. Los dos valores ya vienen normalizados.
export async function duplicateMessage(email: string, key: string): Promise<DuplicateMessage | null> {
  if (await User.exists({ email })) return MESSAGES.emailTaken;
  if (await User.exists({ usernameKey: key })) return MESSAGES.usernameTaken;
  return null;
}

/** Spec 027 (RF-10). */
const USERNAME_CHANGE_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
const USERNAME_TOO_SOON = "solo puedes cambiar tu nombre de usuario una vez cada 30 días";

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof mongoose.mongo.MongoServerError && error.code === 11000;
}

// Datos propios (con correo) solo si el usuario es el de la sesión (RF-4).
function userJson(user: UserDocument, sessionUserId: string): OwnUserJson | PublicUserJson {
  return user.id === sessionUserId.toLowerCase() ? toOwnUserJson(user) : toPublicUserJson(user);
}

// Resumen por juego (RF-12, RF-37; plan, sección 6): la cuenta, las 8 primeras partidas
// guardadas en el orden de RF-28, la tasa de victorias de esas partidas y la tendencia.
// `matchId` se entrega como `id`; `matches` y `readingNumber` no salen; `rankDelta` se omite si falta.
// Spec 020 (RF-5, RF-12, RF-16; plan, §3.4 y §5): si el bloque de partidas tiene origen Riot, se entregan todas las
// guardadas (hasta 20), cada una con su `mode` (las guardadas sin modo salen como `solo`, RF-3), y la tasa de
// victorias es solo la de las 8 últimas de Solo/Dúo (`null` si no hay ninguna). El resto de cuentas, como siempre.
function gameSummaryJson(account: GameAccountDocument) {
  // Spec 019 (RF-2, RF-4): si las partidas las entrega Leetify, el resumen no lleva las simuladas
  // guardadas ni la tasa de victorias; la interfaz las pide en vivo a `/leetify-matches`.
  if (blockOrigins(account.verification).matches === "leetify") {
    return {
      account: toGameAccountJson(account),
      recentMatches: [],
      trend: trend(account.currentRank ?? null, account.rankHistory),
    };
  }
  const accountJson = toGameAccountJson(account);
  // Spec 025 (RF-6): un juego sin partidas o sin historial no las entrega.
  const { offers } = GAMES[account.gameId];
  if (!offers.rankHistory) accountJson.rankHistory = [];
  if (!offers.matches) {
    return { account: accountJson, recentMatches: [], trend: 0 };
  }
  const withModes = hasMatchModes(accountJson.origins.matches);
  const matches: AccountMatch[] = account.matches.map(
    ({ matchId, gameId, playedAt, result, summary, durationMinutes, mode, rankDelta }) => ({
      id: matchId,
      gameId,
      playedAt,
      result,
      summary,
      durationMinutes,
      ...(withModes ? { mode: storedMode(mode) } : {}),
      ...(rankDelta == null ? {} : { rankDelta }),
    }),
  );
  const recent = withModes ? matches : recentMatches(matches);
  return {
    account: accountJson,
    recentMatches: recent,
    winRate: withModes ? soloWinRate(recent) : winRate(recent),
    trend: trend(account.currentRank ?? null, account.rankHistory),
  };
}

export function createUsersRouter({
  jwtSecret,
  nodeEnv,
  now,
  leetify,
  leetifyTimeoutMs = SOURCE_TIMEOUT_MS,
  mail,
}: UsersRouterOptions): Router {
  const router = Router();
  const cookieOptions = sessionCookieOptions(nodeEnv);
  const withUser = createWithUser({ jwtSecret, now });

  router.post("/", async (request, response) => {
    const validation = validateRegistration(request.body);
    if (!validation.ok) {
      // Sin consultar la base (RF-5: las repeticiones se revisan solo con todo válido).
      response.status(400).json({ error: validation.error });
      return;
    }
    const { email, username, usernameKey, password, displayName } = validation.value;

    const duplicate = await duplicateMessage(email, usernameKey);
    if (duplicate !== null) {
      response.status(400).json({ error: duplicate });
      return;
    }

    const passwordHash = await hashPassword(password); // RF-2
    let user;
    try {
      user = await User.create({ email, username, usernameKey, passwordHash, displayName });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        // RF-21: carrera con otro registro; mismo mensaje y prioridad que RF-3, nunca 500.
        const raced = await duplicateMessage(email, usernameKey);
        if (raced !== null) {
          response.status(400).json({ error: raced });
          return;
        }
      }
      throw error; // → errorHandler (500 genérico)
    }

    // Spec 021, RF-1: el correo de verificación. Nunca cambia la respuesta del registro.
    if (mail !== undefined) await sendVerification(mail, { id: user._id.toString(), email: user.email });

    response.status(201).json(toOwnUserJson(user)); // sin Set-Cookie ni X-CSRF-Token (RF-20)
  });

  // Desde aquí, las rutas de la spec 003: la guardia ya comprobó la sesión (RF-1) y que el
  // segmento se puede decodificar (RF-5). `withUser` no se repite en cada ruta.
  router.use(createUserRoutesGuard({ withUser }));

  // RF-2: todos, por fecha de creación y, si empatan, por identificador (D10: lista blanca).
  router.get("/", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const users = await User.find().sort({ createdAt: 1, _id: 1 });
    response.status(200).json(users.map((user) => userJson(user, sessionUserId)));
  });

  // RF-20: (2) `me`, (3) formato → 400, (4) existencia → 404. El id va en minúsculas (D7).
  router.get("/:id", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: target.error });
      return;
    }
    const user = await User.findById(target.id);
    if (user === null) {
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    response.status(200).json(target.own ? toOwnUserJson(user) : toPublicUserJson(user));
  });

  // RF-18: (2) `me`, (3) formato → 400, (4) ajeno → 403 sin consultar la base, (5) cuerpo → 400.
  // Spec 027 (RF-4 a RF-6, RF-10): cambio del nombre de usuario propio.
  router.put("/me/username", withUser, async (request, response) => {
    const validation = validateUsername(request.body);
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const username = validation.value;
    const user = await User.findById(request.userId);
    if (user === null) {
      response.status(401).json({ error: SESSION_MESSAGES.invalidToken });
      return;
    }
    if (username === user.username) {
      response.status(200).json(toOwnUserJson(user));
      return;
    }
    const key = usernameKey(username);
    const instant = clock.now();
    // Cambiar solo las mayúsculas propias no cuenta como cambio de nombre (RF-10).
    const sameName = key === user.usernameKey;
    const limit = new Date(instant.getTime() - USERNAME_CHANGE_INTERVAL_MS);
    let updated;
    try {
      updated = await User.findOneAndUpdate(
        {
          _id: user._id,
          ...(sameName ? {} : { $or: [{ usernameChangedAt: null }, { usernameChangedAt: { $lte: limit } }] }),
        },
        { $set: { username, usernameKey: key, ...(sameName ? {} : { usernameChangedAt: instant }) } },
        { returnDocument: "after" },
      );
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      response.status(400).json({ error: MESSAGES.usernameTaken }); // RF-5
      return;
    }
    if (updated === null) {
      response.status(429).json({ error: USERNAME_TOO_SOON });
      return;
    }
    response.status(200).json(toOwnUserJson(updated));
  });

  router.patch("/:id", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: target.error });
      return;
    }
    if (!target.own) {
      response.status(403).json({ error: USER_TARGET_MESSAGES.forbidden }); // RF-10
      return;
    }
    const validation = validateProfileUpdate(request.body); // RF-19: primer error
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const update = validation.value; // solo las 4 claves validadas y recortadas (RF-9, RF-21)
    // RNF-1: siempre el usuario de la sesión, nunca el id recibido. Sin campos enviados no se
    // escribe (D9); si no, una sola operación atómica sin upsert (D4, RF-22).
    const user =
      Object.keys(update).length === 0
        ? await User.findById(sessionUserId)
        : await User.findOneAndUpdate(
            { _id: sessionUserId },
            { $set: update },
            { returnDocument: "after", runValidators: true, upsert: false },
          );
    if (user === null) {
      // RF-22: la cuenta se borró antes de aplicar la escritura; sin ningún efecto.
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    response.status(200).json(toOwnUserJson(user));
  });

  // RF-18: (2) `me`, (3) formato → 400, (4) ajeno → 403 sin comprobar si existe.
  router.delete("/:id", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: target.error });
      return;
    }
    if (!target.own) {
      response.status(403).json({ error: USER_TARGET_MESSAGES.forbidden }); // RF-10
      return;
    }
    // Spec 004, RF-14, RF-47 y DP-42 (plan, 6.8, P-20): el usuario es lo último que se borra,
    // así que ninguna cuenta se queda sin dueño aunque la eliminación falle. Las llamadas son
    // métodos estáticos sin encadenar para que las pruebas las sustituyan.
    // C1: las cuentas primero. Si lanza, el usuario sigue (estado 1 con todas o algunas).
    await GameAccount.deleteMany({ user: sessionUserId });
    try {
      // C2: el usuario y su disponibilidad en una sola operación (spec 003, RF-11, D1). Con
      // `deletedCount` 0 (una segunda eliminación en curso) la respuesta es la misma:
      // idempotente, nunca 500 (RF-22).
      await User.deleteOne({ _id: sessionUserId });
    } finally {
      // C3: barrido de la cuenta que una vinculación en curso haya creado entre C1 y C2,
      // también si C2 lanza (estado 1 sin cuentas, o estado 2 si ya borró al usuario).
      await GameAccount.deleteMany({ user: sessionUserId });
    }
    // Spec 006, RF-16 y RF-18 (plan, sección 6; Q3 aprobada): C4 va después de C3 para no reordenar
    // C1 a C3 de la 004. Borra las sesiones que organiza y lo quita de las demás (recalculando su
    // estado). No está en el `finally`: solo corre si C2 y C3 terminaron, así que si C2 lanza el
    // usuario sigue con sus sesiones intactas. Riesgo aceptado: si C4 lanza, el usuario ya no
    // existe, la respuesta es 500 y las sesiones residuales quedan ocultas por RF-24 (repetir la
    // eliminación ya da 401 "token inválido").
    await PlaySession.deleteMany({ host: sessionUserId });
    await removeUserFromSessions(sessionUserId);
    // Spec 013, RF-26 (plan, 4.5): C5 borra el intento de verificación con Steam abierto. Va tras
    // C4 y fuera del `finally`, igual que ella. Si lanzara, el intento residual es inservible
    // (`withUser` responde 401 al usuario que ya no existe) y el índice TTL lo borra (RNF-7).
    await SteamAttempt.deleteMany({ user: sessionUserId });
    // Spec 014, RF-29 (plan, §3.1): C6 borra los desafíos de verificación con Riot del usuario.
    // Va tras C5 y fuera del `finally`, igual que C4 y C5. Si lanzara, los desafíos residuales
    // son inservibles (`withUser` responde 401) y el índice TTL en `deleteAt` los borra (RF-28).
    await RiotChallenge.deleteMany({ user: sessionUserId });
    // Spec 021: C7 borra los enlaces de correo pendientes. Si lanzara, son inservibles (consumirlos
    // exige que el usuario exista) y el índice TTL los borra.
    await deleteTokens(sessionUserId);
    // Spec 026: C8 borra sus amistades y solicitudes. Si lanzara, las residuales quedan ocultas,
    // porque las listas omiten a los usuarios que ya no existen.
    await deleteFriendships(sessionUserId);
    // La cookie solo se borra si terminaron C1, C2, C3, C4, C5 y C6: tras un 500 en C1 o C2 la
    // sesión sigue sirviendo para repetir la eliminación mientras el usuario exista.
    response.clearCookie(SESSION_COOKIE, cookieOptions); // mismos atributos que la emisión
    response.status(204).end();
  });

  // RF-20: (2) `me`, (3) formato → 400, (4) existencia → 404. Cualquiera puede leer la de otro.
  router.get("/:id/availability", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: target.error });
      return;
    }
    const user = await User.findById(target.id, { availability: 1 });
    if (user === null) {
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    // RF-12: lista directa en el orden guardado; sin el campo, el default de Mongoose (`[]`).
    response.status(200).json([...user.availability]);
  });

  // RF-18: (2) `me`, (3) formato → 400, (4) ajeno → 403 sin consultar la base, (5) cuerpo → 400.
  router.put("/:id/availability", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: target.error });
      return;
    }
    if (!target.own) {
      response.status(403).json({ error: USER_TARGET_MESSAGES.forbidden }); // RF-10
      return;
    }
    const validation = validateAvailability(request.body); // RF-14: primer error; `user` se ignora
    if (!validation.ok) {
      response.status(400).json({ error: validation.error });
      return;
    }
    // RNF-1: siempre el usuario de la sesión. Una sola operación atómica sin upsert (D4, RF-22).
    const user = await User.findOneAndUpdate(
      { _id: sessionUserId },
      { $set: { availability: validation.value } },
      { returnDocument: "after", runValidators: true, upsert: false },
    );
    if (user === null) {
      // RF-22: la cuenta se borró antes de aplicar la escritura; sin ningún efecto.
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    response.status(200).json([...user.availability]); // RF-13: sin repetidos, orden de primera aparición
  });

  // RF-13, RF-29: (sesión, guardia) → formato del usuario o `me` → juego → usuario existe →
  // cuenta en ese juego. Cualquiera con sesión puede leer el resumen de otro (RF-12).
  router.get("/:id/games/:gameId", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: ACCOUNT_ERRORS.invalidId });
      return;
    }
    const { gameId } = request.params;
    if (!isGameId(gameId)) {
      response.status(400).json({ error: ACCOUNT_ERRORS.invalidGame });
      return;
    }
    if ((await User.exists({ _id: target.id })) === null) {
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    const account = await GameAccount.findOne({ user: target.id, gameId });
    if (account === null) {
      response.status(404).json({ error: ACCOUNT_ERRORS.noAccountForGame });
      return;
    }
    // Spec 026 (RF-10, RNF-1): sin permiso, ni partidas, ni tasa, ni historial, ni horas.
    const accountJson = toGameAccountJson(account);
    if (!(await seesStats(accountJson, sessionUserId))) {
      response
        .status(200)
        .json({ account: restrictAccount(accountJson), recentMatches: [], trend: 0, statsRestricted: true });
      return;
    }
    response.status(200).json(gameSummaryJson(account));
  });

  // Spec 019 (plan, §3; RF-1, RF-2, RF-6, RF-7, RF-8): partidas de Leetify pedidas en vivo y nunca
  // guardadas. Mismas comprobaciones que el resumen; un fallo de Leetify es 200 `available: false`
  // (P19-2), así la ficha nunca se rompe.
  router.get("/:id/games/:gameId/leetify-matches", async (request, response) => {
    const sessionUserId = request.userId ?? "";
    const target = resolveUserTarget(request.params.id, sessionUserId);
    if (!target.ok) {
      response.status(400).json({ error: ACCOUNT_ERRORS.invalidId });
      return;
    }
    const { gameId } = request.params;
    if (!isGameId(gameId)) {
      response.status(400).json({ error: ACCOUNT_ERRORS.invalidGame });
      return;
    }
    if ((await User.exists({ _id: target.id })) === null) {
      response.status(404).json({ error: USER_TARGET_MESSAGES.userNotFound });
      return;
    }
    const account = await GameAccount.findOne({ user: target.id, gameId });
    if (account === null) {
      response.status(404).json({ error: ACCOUNT_ERRORS.noAccountForGame });
      return;
    }
    const steamId = account.verification?.externalId;
    if (blockOrigins(account.verification).matches !== "leetify" || steamId === undefined) {
      response.status(404).json({ error: LEETIFY_MATCH_ERRORS.notFromLeetify });
      return;
    }
    // Spec 026 (RF-12): a quien no puede verlas no se le piden a la fuente externa.
    if (!(await seesStats(toGameAccountJson(account), sessionUserId))) {
      response.status(200).json({ available: false, matches: [], restricted: true });
      return;
    }
    const reading = await readMatchesWithTimeout(leetify, steamId, leetifyTimeoutMs);
    response
      .status(200)
      .json(reading.kind === "matches" ? { available: true, matches: reading.matches } : { available: false, matches: [] });
  });

  return router;
}
