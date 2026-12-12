// Amistades (spec 026, RF-1 a RF-7, RNF-2, RNF-3): `/api/friends`. Todo con sesión y siempre sobre el
// usuario de la sesión. Las respuestas solo llevan los datos públicos mínimos de cada persona.
import { Router } from "express";
import { pairKey } from "../domain/friendship.ts";
import { Friendship } from "../models/friendship.ts";
import { User } from "../models/user.ts";
import { readField } from "../services/credentials.ts";
import { isDuplicateKeyError } from "../services/emailTokens.ts";
import type { SessionGuardOptions } from "../utils/middleware.ts";
import { createWithUser } from "../utils/middleware.ts";

export const FRIEND_MESSAGES = {
  invalidId: "id con formato inválido",
  userNotFound: "usuario no encontrado",
  self: "no puedes enviarte una solicitud a ti mismo",
  alreadyFriends: "ya son amigos",
  alreadySent: "ya enviaste una solicitud",
  requestNotFound: "la solicitud ya no existe",
  notFriends: "no son amigos",
} as const;

const ID_PATTERN = /^[0-9a-f]{24}$/i;

export interface FriendRef {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
}

/** Los datos de las personas de una lista; las cuentas eliminadas no aparecen. */
async function friendRefs(ids: readonly string[]): Promise<Map<string, FriendRef>> {
  const users = await User.find({ _id: { $in: ids } }, { username: 1, displayName: 1, avatarColor: 1 }).lean();
  return new Map(
    users.map((user) => [
      user._id.toString(),
      { id: user._id.toString(), username: user.username, displayName: user.displayName, avatarColor: user.avatarColor },
    ]),
  );
}

async function listFor(userId: string) {
  const relations = await Friendship.find({ $or: [{ requester: userId }, { recipient: userId }] })
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const own = userId.toLowerCase();
  const entries = relations.map((relation) => {
    const sent = relation.requester.toString() === own;
    const other = (sent ? relation.recipient : relation.requester).toString();
    return { id: relation._id.toString(), status: relation.status, sent, other };
  });
  const refs = await friendRefs(entries.map((entry) => entry.other));
  const friends: FriendRef[] = [];
  const incoming: { id: string; user: FriendRef }[] = [];
  const outgoing: { id: string; user: FriendRef }[] = [];
  for (const entry of entries) {
    const user = refs.get(entry.other);
    if (user === undefined) continue;
    if (entry.status === "accepted") friends.push(user);
    else (entry.sent ? outgoing : incoming).push({ id: entry.id, user });
  }
  return { friends, incoming, outgoing };
}

export function createFriendsRouter({ jwtSecret, now }: SessionGuardOptions): Router {
  const router = Router();
  router.use(createWithUser({ jwtSecret, now }));

  router.get("/", async (request, response) => {
    response.status(200).json(await listFor(request.userId ?? ""));
  });

  router.post("/requests", async (request, response) => {
    const me = (request.userId ?? "").toLowerCase();
    const raw = readField(request.body, "userId");
    if (typeof raw !== "string" || !ID_PATTERN.test(raw)) {
      response.status(400).json({ error: FRIEND_MESSAGES.invalidId });
      return;
    }
    const other = raw.toLowerCase();
    if (other === me) {
      response.status(400).json({ error: FRIEND_MESSAGES.self });
      return;
    }
    if ((await User.exists({ _id: other })) === null) {
      response.status(404).json({ error: FRIEND_MESSAGES.userNotFound });
      return;
    }
    const pair = pairKey(me, other);
    try {
      await Friendship.create({ pair, requester: me, recipient: other, status: "pending" });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      // RF-5: si la solicitud pendiente venía del otro, con esta ya son amigos.
      const accepted = await Friendship.findOneAndUpdate(
        { pair, recipient: me, status: "pending" },
        { $set: { status: "accepted" } },
      );
      if (accepted !== null) {
        response.status(200).json(await listFor(me));
        return;
      }
      const current = await Friendship.findOne({ pair }, { status: 1 }).lean();
      const message = current?.status === "accepted" ? FRIEND_MESSAGES.alreadyFriends : FRIEND_MESSAGES.alreadySent;
      response.status(409).json({ error: message });
      return;
    }
    response.status(201).json(await listFor(me));
  });

  // RF-2: solo acepta el destinatario, y solo una solicitud que siga pendiente.
  router.post("/requests/:id/accept", async (request, response) => {
    const me = request.userId ?? "";
    const { id } = request.params;
    const accepted = ID_PATTERN.test(id)
      ? await Friendship.findOneAndUpdate(
          { _id: id, recipient: me, status: "pending" },
          { $set: { status: "accepted" } },
        )
      : null;
    if (accepted === null) {
      response.status(404).json({ error: FRIEND_MESSAGES.requestNotFound });
      return;
    }
    response.status(200).json(await listFor(me));
  });

  // RF-3: rechaza quien la recibió o cancela quien la envió.
  router.delete("/requests/:id", async (request, response) => {
    const me = request.userId ?? "";
    const { id } = request.params;
    const removed = ID_PATTERN.test(id)
      ? await Friendship.findOneAndDelete({ _id: id, status: "pending", $or: [{ requester: me }, { recipient: me }] })
      : null;
    if (removed === null) {
      response.status(404).json({ error: FRIEND_MESSAGES.requestNotFound });
      return;
    }
    response.status(200).json(await listFor(me));
  });

  // RF-6: deshace la relación para los dos.
  router.delete("/:userId", async (request, response) => {
    const me = request.userId ?? "";
    const { userId } = request.params;
    const removed = ID_PATTERN.test(userId)
      ? await Friendship.findOneAndDelete({ pair: pairKey(me, userId), status: "accepted" })
      : null;
    if (removed === null) {
      response.status(404).json({ error: FRIEND_MESSAGES.notFriends });
      return;
    }
    response.status(200).json(await listFor(me));
  });

  return router;
}
