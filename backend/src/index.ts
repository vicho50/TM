// Punto de entrada: única pieza con efectos de proceso (plan §3.6).
// RF-2, RF-11, RF-15, RF-20, RF-21: si la configuración es inválida, el proceso termina con
// código 1 antes de conectar o escuchar. El mensaje va directo a la salida de error, fuera
// del logger, para que se vea en todos los entornos, también en prueba (RNF-1, D10).
// RF-12, RF-13, RF-14: si el arranque falla (base no disponible o dirección/puerto no
// utilizable), el mensaje va por el logger (callado en prueba, D10) y el código es 1.
// Spec 010 (RF-1, D-2, D-4): en producción sirve la interfaz compilada de `backend/dist` y, si
// falta su `index.html`, termina con código 1 antes de conectar.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { checkGames } from "./domain/gameCheck.ts";
import { GAMES } from "./domain/games.ts";
import { startServer } from "./server.ts";
import { createCachedLeetifyClient } from "./services/leetifyCache.ts";
import { createLeetifyClient } from "./services/leetifyClient.ts";
import { createMailer } from "./services/mailer.ts";
import { createRiotClient } from "./services/riotClient.ts";
import { createSteamClient } from "./services/steamClient.ts";
import { formatConfigErrors, loadConfig } from "./utils/config.ts";
import { logger } from "./utils/logger.ts";

const result = loadConfig();
if (!result.ok) {
  process.stderr.write(formatConfigErrors(result.errors) + "\n");
  process.exit(1);
}

// D-2: carpeta fija y relativa a este archivo; vale igual desde `src/` y desde `out/`.
let uiDir: string | undefined;
if (result.config.nodeEnv === "production") {
  uiDir = fileURLToPath(new URL("../dist", import.meta.url));
  if (!existsSync(join(uiDir, "index.html"))) {
    process.stderr.write("falta la interfaz compilada en backend/dist: ejecuta npm run build:ui\n");
    process.exit(1);
  }
}

try {
  // Spec 013 (RF-22, RNF-2) y spec 014 (RF-38, RNF-4): las claves solo construyen sus clientes;
  // sin ellas no hay integración y `/api/steam` o `/api/riot` responden que no están disponibles.
  // Spec 015 (D24, P15-9): Leetify funciona sin clave, así que su cliente se construye siempre.
  // Spec 021 (RF-13, RF-14): sin envío configurado no hay integración de correo.
  // Spec 025 (RF-3): con una descripción de juego incompleta, el servidor no arranca.
  const gameProblems = checkGames(GAMES);
  if (gameProblems.length > 0) {
    process.stderr.write(`descripciones de juego no válidas:\n${gameProblems.join("\n")}\n`);
    process.exit(1);
  }
  const { jwtSecret, nodeEnv, steam, riot, leetify, mail } = result.config;
  const app = createApp({
    jwtSecret,
    nodeEnv,
    // Spec 023: las partidas se guardan 15 minutos en memoria para consultar menos a Leetify.
    leetifyClient: createCachedLeetifyClient(createLeetifyClient({ apiKey: leetify.apiKey })),
    ...(uiDir === undefined ? {} : { uiDir }),
    ...(steam === null
      ? {}
      : { steamIntegration: { publicUrl: steam.publicUrl, client: createSteamClient({ apiKey: steam.apiKey }) } }),
    ...(riot === null
      ? {}
      : { riotIntegration: { client: createRiotClient({ apiKey: riot.apiKey }) } }),
    ...(mail === null
      ? {}
      : { mailIntegration: { mailer: createMailer(mail, logger), publicUrl: mail.publicUrl } }),
  });
  await startServer(result.config, { app, log: logger });
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
