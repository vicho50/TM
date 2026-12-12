import type { GameId, RankSnapshot } from './types';

/**
 * Catálogo de juegos soportados.
 *
 * Agregar un cuarto título consiste en añadir una entrada aquí (con su escala
 * de tiers y el formato de su identificador de cuenta): el resto de la
 * aplicación —selectores, pestañas de perfil, filtros, agenda— se genera a
 * partir de este catálogo.
 */
export interface Range {
  min: number;
  max: number;
}

/** Azar reproducible que recibe el resumen de una partida simulada. */
export interface Dice {
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

export interface GameScale {
  /** Cuántos de los primeros tiers tienen divisiones (0 = ninguno). */
  tiersWithDivisions: number;
  /** Puntos propios del juego en el escalón dado, de `stepCount` escalones. */
  pointsBand(stepIndex: number, stepCount: number): Range;
  /** Cómo se mide la diferencia entre dos jugadores: escala 0 a 100 o puntos (100 por división). */
  distance: 'scale' | 'points';
}

export interface GameSimulation {
  durationMinutes: Range;
  pointsPerMatch: Range;
  /** El orden en que consume el dado es parte del contrato: cambiarlo cambia las lecturas. */
  summary(dice: Dice, result: 'win' | 'loss'): string;
}

export interface GameDefinition {
  id: GameId;
  name: string;
  shortName: string;
  accent: string;
  /**
   * La misma tinta como referencia a un token de `tokens.css` (`var(--game-ink-<id>)`): la usan los
   * componentes migrados (pestañas, puntos y chips). `games.test.ts` exige que valga lo mismo que `accent`.
   */
  inkVar: string;
  /** Cómo se llama el identificador de cuenta dentro del juego. */
  handleLabel: string;
  handlePlaceholder: string;
  /** Validación mínima del identificador en el formulario de vinculación. */
  handlePattern: RegExp;
  regions: string[];
  /** Tiers de menor a mayor. */
  tiers: string[];
  /** Divisiones dentro de cada tier, de menor a mayor. Vacío si no aplica. */
  divisions: string[];
  /** Nombre de los puntos internos del juego. */
  pointsLabel: string;
  /** Spec 025: escala de rango, bloques de datos, mensaje de identificador inválido y simulación. */
  scale: GameScale;
  offers: { rankHistory: boolean; matches: boolean };
  handleError: string;
  simulation: GameSimulation;
  /** Filtro de diferencia máxima en Coincidencias. */
  distanceFilter: { unit: string; min: number; max: number; step: number; initial: number; hint: string };
}

const CHAMPIONS = ['Ahri', 'Jinx', 'Thresh', 'Lee Sin', 'Lux', 'Ezreal', 'Leona', 'Yasuo'] as const;
const OPERATORS = ['Ash', 'Thermite', 'Sledge', 'Mute', 'Valkyrie', 'Thatcher', 'Smoke', 'Doc'] as const;
const MAPS = ['Mirage', 'Inferno', 'Nuke', 'Ancient', 'Anubis', 'Dust II', 'Train'] as const;

const SCALE_FILTER = { unit: 'pts', min: 0, max: 50, step: 5, initial: 25, hint: 'Sobre la escala normalizada 0-100 que permite comparar juegos con escalas distintas.' };

export const GAMES: Record<GameId, GameDefinition> = {
  lol: {
    id: 'lol',
    name: 'League of Legends',
    shortName: 'LoL',
    accent: '#c8963e',
    inkVar: 'var(--game-ink-lol)',
    handleLabel: 'Riot ID',
    handlePlaceholder: 'Nombre#TAG',
    handlePattern: /^.{3,16}#[A-Za-z0-9]{2,5}$/,
    regions: ['LAS', 'LAN', 'NA', 'EUW', 'EUNE', 'BR', 'KR'],
    tiers: [
      'Iron',
      'Bronze',
      'Silver',
      'Gold',
      'Platinum',
      'Emerald',
      'Diamond',
      'Master',
      'Grandmaster',
      'Challenger',
    ],
    divisions: ['IV', 'III', 'II', 'I'],
    pointsLabel: 'LP',
    scale: {
      tiersWithDivisions: 7,
      pointsBand: (stepIndex) => (stepIndex < 28 ? { min: 0, max: 99 } : { min: 0, max: 999 }),
      distance: 'points',
    },
    offers: { rankHistory: true, matches: true },
    handleError: 'Riot ID no válido: usa el formato Nombre#TAG, con 3 a 16 caracteres antes de # y 2 a 5 letras o dígitos después',
    simulation: {
      durationMinutes: { min: 20, max: 45 },
      pointsPerMatch: { min: 12, max: 25 },
      summary: (dice) => {
        const champion = dice.pick(CHAMPIONS);
        const kills = dice.int(0, 15);
        const deaths = dice.int(0, 12);
        const assists = dice.int(0, 20);
        return `${champion} · ${kills}/${deaths}/${assists}`;
      },
    },
    distanceFilter: { unit: 'div.', min: 1, max: 30, step: 1, initial: 7, hint: 'Cada división son 100 LP; desde Master cuentan los LP.' },
  },
  r6: {
    id: 'r6',
    name: 'Rainbow Six Siege',
    shortName: 'R6',
    accent: '#3ea0c8',
    inkVar: 'var(--game-ink-r6)',
    handleLabel: 'Ubisoft ID',
    handlePlaceholder: 'tu-nombre-ubisoft',
    handlePattern: /^[A-Za-z0-9._-]{3,20}$/,
    regions: ['LATAM', 'NCSA', 'EMEA', 'APAC'],
    tiers: [
      'Copper',
      'Bronze',
      'Silver',
      'Gold',
      'Platinum',
      'Emerald',
      'Diamond',
      'Champion',
    ],
    divisions: ['V', 'IV', 'III', 'II', 'I'],
    pointsLabel: 'MMR',
    scale: {
      tiersWithDivisions: 7,
      pointsBand: (stepIndex, stepCount) =>
        stepIndex === stepCount - 1
          ? { min: 4500, max: 4999 }
          : { min: 1000 + 100 * stepIndex, max: 1000 + 100 * stepIndex + 99 },
      distance: 'scale',
    },
    offers: { rankHistory: true, matches: true },
    handleError: 'Ubisoft ID no válido: usa de 3 a 20 letras, dígitos, punto, guion o guion bajo',
    simulation: {
      durationMinutes: { min: 15, max: 40 },
      pointsPerMatch: { min: 15, max: 35 },
      summary: (dice) => {
        const operator = dice.pick(OPERATORS);
        const kills = dice.int(0, 12);
        return `${operator} · ${kills} bajas`;
      },
    },
    distanceFilter: SCALE_FILTER,
  },
  cs2: {
    id: 'cs2',
    name: 'Counter-Strike 2',
    shortName: 'CS2',
    accent: '#d97a45',
    inkVar: 'var(--game-ink-cs2)',
    handleLabel: 'SteamID64',
    handlePlaceholder: '7656119xxxxxxxxxx',
    handlePattern: /^7656119\d{10}$/,
    regions: ['South America', 'North America', 'Europe', 'Asia'],
    tiers: [
      'Grey',
      'Light Blue',
      'Blue',
      'Purple',
      'Pink',
      'Red',
      'Gold',
    ],
    divisions: [],
    pointsLabel: 'CS Rating',
    scale: {
      tiersWithDivisions: 0,
      pointsBand: (stepIndex, stepCount) =>
        stepIndex === stepCount - 1
          ? { min: 30000, max: 34999 }
          : { min: 5000 * stepIndex, max: 5000 * stepIndex + 4999 },
      distance: 'scale',
    },
    offers: { rankHistory: true, matches: true },
    handleError: 'SteamID64 no válido: son 17 dígitos que empiezan por 7656119',
    simulation: {
      durationMinutes: { min: 25, max: 50 },
      pointsPerMatch: { min: 50, max: 300 },
      summary: (dice, result) => {
        const map = dice.pick(MAPS);
        const rounds = dice.int(0, 11);
        return result === 'win' ? `${map} · 13-${rounds}` : `${map} · ${rounds}-13`;
      },
    },
    distanceFilter: SCALE_FILTER,
  },
};

/** Catálogo como lista, en el orden en que se muestra en la interfaz. */
export const GAME_LIST: GameDefinition[] = Object.values(GAMES);

export const GAME_IDS: GameId[] = GAME_LIST.map((game) => game.id);

export function getGame(gameId: GameId): GameDefinition {
  return GAMES[gameId];
}

export function isGameId(value: string): value is GameId {
  return value in GAMES;
}

/** Texto corto de un rango, ej. `Platinum II · 47 LP`. */
export function formatRank(gameId: GameId, rank: RankSnapshot): string {
  const game = getGame(gameId);
  const base = rank.division ? `${rank.tier} ${rank.division}` : rank.tier;
  return rank.points === undefined ? base : `${base} · ${rank.points} ${game.pointsLabel}`;
}
