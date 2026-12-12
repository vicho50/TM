// Arranque del servidor (plan §2.3 y §3.6): validar ya ocurrió en `loadConfig`; aquí se
// conecta a la base y solo después se escucha (RF-14). La conexión no vive en `app.ts` (D3).
import http from "node:http";
import type { RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import mongoose from "mongoose";
import { canonicalHandle } from "./domain/rankSimulator.ts";
import { EmailToken } from "./models/emailToken.ts";
import { GameAccount } from "./models/gameAccount.ts";
import { RiotChallenge } from "./models/riotChallenge.ts";
import { SteamAttempt } from "./models/steamAttempt.ts";
import { User } from "./models/user.ts";
import type { Config, DatabaseConfig } from "./utils/config.ts";
import type { Logger } from "./utils/logger.ts";

// RF-13: plazo del controlador para encontrar el servidor de la base (D5).
export const DB_CONNECT_TIMEOUT_MS = 10_000;

// Error de arranque con un mensaje ya apto para mostrarse (en español, sin URI de la base).
// Sin propiedades de parámetro para respetar `erasableSyntaxOnly`.
export class StartupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StartupError";
  }
}

// RF-18: dirección real de escucha como URL. Las IPv6 van entre corchetes.
export function describeListenAddress(address: AddressInfo | string | null): string {
  if (address === null) return "dirección desconocida";
  if (typeof address === "string") return address;
  const host = address.address.includes(":") ? `[${address.address}]` : address.address;
  return `http://${host}:${address.port}`;
}

// RF-12: dirección (o todas las interfaces) y puerto que no se pudieron usar.
export function listenFailureMessage(
  host: string | null,
  port: number,
  code: string | undefined,
): string {
  const where = host === null ? "todas las interfaces" : host;
  const suffix = code === undefined ? "" : ` (${code})`;
  return `no se pudo escuchar en ${where}, puerto ${port}${suffix}`;
}

// D3, D5: el propio `connect` rechaza al vencer el plazo, sin reintentos de fondo.
export async function connectDatabase(db: DatabaseConfig): Promise<void> {
  await mongoose.connect(db.uri, { dbName: db.name, serverSelectionTimeoutMS: DB_CONNECT_TIMEOUT_MS });
}

// Spec 002, RF-21 (D14): los índices únicos de `email` y `usernameKey` existen antes de
// aceptar la primera petición, sin depender del `autoIndex` en segundo plano.
// Spec 004, RF-5 (plan, sección 8): igual con el índice único `{ user, gameId }` de las cuentas.
// Spec 012 (RF-2, RF-10; P12-1, P12-3, P12-4): índice único parcial de la verificación y una
// pasada idempotente sobre las cuentas anteriores: completa `handleKey` y retira el `verified`
// que guardaba el modelo antiguo (esas cuentas quedan sin verificar).
export async function prepareDatabase(): Promise<void> {
  await User.init();
  await GameAccount.init();
  await SteamAttempt.init(); // spec 013: índice único por usuario e índice TTL (RNF-7)
  await RiotChallenge.init(); // spec 014: índices de consulta e índice TTL en deleteAt (RF-28, P14-1)
  await EmailToken.init(); // spec 021: un enlace por usuario y propósito, e índice TTL
  await migrateAccounts();
}

// Con el driver y no con el modelo: `verified` ya no está en el esquema (modo estricto).
// Spec 015, RF-20 y D9: las cuentas de CS2 verificadas con Steam sin `premier` son las de la spec
// 013, con rango e historial simulados; pasan a «rango no disponible» (sin rango y sin historial)
// hasta que su dueño resincronice. El criterio es el estado de la cuenta, no una fecha, y la
// pasada es idempotente: una cuenta que ya tiene `premier` no vuelve a coincidir. No consulta
// Leetify. Las partidas simuladas se conservan (RF-13).
export async function migrateAccounts(): Promise<void> {
  const collection = GameAccount.collection;
  const missing = await collection
    .find({ handleKey: { $exists: false } }, { projection: { handle: 1 } })
    .toArray();
  for (const { _id, handle } of missing) {
    if (typeof handle === "string") {
      await collection.updateOne({ _id }, { $set: { handleKey: canonicalHandle(handle) } });
    }
  }
  await collection.updateMany({ verified: { $exists: true } }, { $unset: { verified: "" } });
  await collection.updateMany(
    { gameId: "cs2", "verification.source": "steam", premier: { $exists: false } },
    { $set: { premier: "unavailable", currentRank: null, rankHistory: [] } },
  );
  // Spec 015, RF-24 y D27: sin historial real guardado. Las cuentas de CS2 verificadas con Steam
  // pierden su historial (el simulado de antes y el que dejó la primera versión de la 015); solo
  // se vacía `rankHistory`, no `premier` ni `currentRank`. Las sin verificar (historial
  // simulado, RF-22) y las de Riot no coinciden con el filtro. Idempotente, sin Leetify.
  await collection.updateMany(
    { gameId: "cs2", "verification.source": "steam", "rankHistory.0": { $exists: true } },
    { $set: { rankHistory: [] } },
  );
}

function errorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

// D4: eventos `listening` / `error` de Node envueltos en una promesa (RF-10, RF-12).
export function listen(app: RequestListener, port: number, host: string | null): Promise<http.Server> {
  const server = http.createServer(app);
  return new Promise((resolve, reject) => {
    const onError = (error: unknown) => {
      server.off("listening", onListening);
      reject(new StartupError(listenFailureMessage(host, port, errorCode(error))));
    };
    const onListening = () => {
      server.off("error", onError);
      resolve(server);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    if (host === null) server.listen(port);
    else server.listen(port, host);
  });
}

export interface StartServerDeps {
  app: RequestListener;
  log: Logger;
}

export async function startServer(config: Config, { app, log }: StartServerDeps): Promise<http.Server> {
  try {
    await connectDatabase(config.db); // RF-14: antes de escuchar
  } catch {
    // RF-13: el mensaje no incluye la URI, que puede llevar credenciales.
    throw new StartupError("la base de datos no está disponible: no se pudo conectar en 10 s");
  }
  try {
    await prepareDatabase(); // spec 002, RF-21: entre conectar y escuchar
  } catch {
    await mongoose.disconnect();
    throw new StartupError("no se pudieron preparar los índices de la base de datos");
  }
  let server: http.Server;
  try {
    server = await listen(app, config.port, config.host);
  } catch (error) {
    await mongoose.disconnect(); // RF-12
    throw error;
  }
  log.info(`servidor escuchando en ${describeListenAddress(server.address())}`); // RF-18
  return server;
}
