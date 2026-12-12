// Lecturas y borrados de amistades (spec 026) y aplicación de la visibilidad a las cuentas que salen
// en una respuesta (RF-10, RF-11, RNF-1): se consulta en cada petición, así un cambio rige desde la
// siguiente.
import { canSeeStats, pairKey, restrictAccount } from "../domain/friendship.ts";
import { Friendship } from "../models/friendship.ts";
import type { GameAccountJson } from "../models/gameAccount.ts";

export async function areFriends(a: string, b: string): Promise<boolean> {
  return (await Friendship.exists({ pair: pairKey(a, b), status: "accepted" })) !== null;
}

/** Identificadores de los amigos de un usuario. */
export async function friendIdsOf(userId: string): Promise<Set<string>> {
  const relations = await Friendship.find(
    { status: "accepted", $or: [{ requester: userId }, { recipient: userId }] },
    { requester: 1, recipient: 1 },
  ).lean();
  const own = userId.toLowerCase();
  return new Set(
    relations.map((relation) => {
      const requester = relation.requester.toString();
      return requester === own ? relation.recipient.toString() : requester;
    }),
  );
}

export function presentAccount(account: GameAccountJson, viewerId: string, friends: ReadonlySet<string>): GameAccountJson {
  const visible = canSeeStats({
    viewerId,
    ownerId: account.userId,
    visibility: account.statsVisibility,
    friends: friends.has(account.userId),
  });
  return visible ? account : restrictAccount(account);
}

/** Las cuentas tal como puede verlas `viewerId`; solo consulta amistades si alguna es restringida. */
export async function presentAccounts(accounts: readonly GameAccountJson[], viewerId: string): Promise<GameAccountJson[]> {
  const restricted = accounts.some((account) => account.statsVisibility === "friends" && account.userId !== viewerId);
  const friends = restricted ? await friendIdsOf(viewerId) : new Set<string>();
  return accounts.map((account) => presentAccount(account, viewerId, friends));
}

/** `true` si `viewerId` puede ver las estadísticas de la cuenta (RF-10). */
export async function seesStats(account: GameAccountJson, viewerId: string): Promise<boolean> {
  const { userId: ownerId, statsVisibility: visibility } = account;
  if (canSeeStats({ viewerId, ownerId, visibility, friends: false })) return true;
  return areFriends(viewerId, ownerId);
}

export async function deleteFriendships(userId: string): Promise<void> {
  await Friendship.deleteMany({ $or: [{ requester: userId }, { recipient: userId }] });
}
