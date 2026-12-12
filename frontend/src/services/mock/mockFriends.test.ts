// Spec 026: el modo simulado aplica las mismas reglas de amistad y visibilidad que el servidor.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

const { mockApi, resetMockDatabase } = await import('./mockApi');

const PASSWORD = 'clave-segura-1';

async function register(name: string): Promise<string> {
  await mockApi.auth.register({ email: `${name}@example.com`, username: name, password: PASSWORD, displayName: name });
  const result = await enter(name);
  if ('mfaRequired' in result) throw new Error('sin segundo factor');
  return result.id;
}
const enter = (name: string) => mockApi.auth.login({ email: `${name}@example.com`, password: PASSWORD });

describe('amigos y visibilidad en el modo simulado', () => {
  beforeEach(() => {
    store.clear();
    resetMockDatabase();
  });

  it('solo un amigo ve las estadísticas de una cuenta «solo amigos»', async () => {
    const ana = await register('ana');
    const account = await mockApi.profile.linkAccount({ gameId: 'lol', handle: 'Ana#LAS', region: 'LAS' });
    await mockApi.profile.setVisibility(account.id, 'friends');

    const beto = await register('beto');
    const hidden = await mockApi.users.getGameSummary(ana, 'lol');
    expect(hidden.statsRestricted).toBe(true);
    expect(hidden.recentMatches).toEqual([]);
    expect(hidden.account.rankHistory).toEqual([]);
    expect(hidden.account.currentRank).not.toBeNull();

    const sent = await mockApi.friends.send(ana);
    expect(sent.outgoing).toHaveLength(1);
    await enter('ana');
    const [request] = (await mockApi.friends.list()).incoming;
    expect((await mockApi.friends.accept(request?.id ?? '')).friends.map((friend) => friend.id)).toEqual([beto]);

    await enter('beto');
    const seen = await mockApi.users.getGameSummary(ana, 'lol');
    expect(seen.statsRestricted).toBeUndefined();
    expect(seen.recentMatches.length).toBeGreaterThan(0);

    await mockApi.friends.remove(ana);
    expect((await mockApi.users.getGameSummary(ana, 'lol')).statsRestricted).toBe(true);
    // El simulado añade latencia a cada petición.
  }, 30_000);
});
