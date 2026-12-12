import { AppButton } from '@/shared/components/AppButton';
import { MutationNotice } from '@/shared/components/MutationNotice';
import { api } from '@/services/api';
import { useFriendAction, useFriends } from '../hooks';
import '../friends.css';

/** Estado de la amistad con el jugador de la ficha y sus acciones (spec 026, RF-1 a RF-6). */
export function FriendshipActions({ playerId }: { playerId: string }) {
  const friends = useFriends();
  const action = useFriendAction();
  if (friends.data === undefined) return null;

  const { incoming, outgoing } = friends.data;
  const isFriend = friends.data.friends.some((friend) => friend.id === playerId);
  const received = incoming.find((request) => request.user.id === playerId);
  const sent = outgoing.find((request) => request.user.id === playerId);
  const busy = action.isPending;

  return (
    <div className="friend-actions">
      {isFriend ? (
        <>
          <span className="note">Son amigos</span>
          <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.remove(playerId))}>
            Eliminar de mis amigos
          </AppButton>
        </>
      ) : received ? (
        <>
          <span className="note">Te envió una solicitud de amistad</span>
          <AppButton type="button" tone="pen" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.accept(received.id))}>
            Aceptar
          </AppButton>
          <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.removeRequest(received.id))}>
            Rechazar
          </AppButton>
        </>
      ) : sent ? (
        <>
          <span className="note">Solicitud enviada</span>
          <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.removeRequest(sent.id))}>
            Cancelar solicitud
          </AppButton>
        </>
      ) : (
        <AppButton type="button" tone="pen" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.send(playerId))}>
          Agregar amigo
        </AppButton>
      )}
      <MutationNotice error={action.error} />
    </div>
  );
}
