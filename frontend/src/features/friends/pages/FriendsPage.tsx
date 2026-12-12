import { Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { playerPath } from '@/app/routes';
import type { FriendRef } from '@/domain/types';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Monogram } from '@/shared/components/Monogram';
import { MutationNotice } from '@/shared/components/MutationNotice';
import { Blank, Failure, SheetSkeleton } from '@/shared/components/States';
import { useDocumentTitle } from '@/shared/hooks/useDocumentTitle';
import { useFriendAction, useFriends } from '../hooks';
import '../friends.css';

/** Amigos y solicitudes recibidas y enviadas, solo las propias (spec 026, RF-7). */
export default function FriendsPage() {
  useDocumentTitle('Amigos');
  const friends = useFriends();
  const action = useFriendAction();
  const busy = action.isPending;

  return (
    <>
      <header className="sheet sheet--punched">
        <div className="sheet__head">
          <div className="grow">
            <h1 className="doc-title">Amigos</h1>
            <p className="note note--faint">Agrega amigos desde la ficha de cada jugador.</p>
          </div>
        </div>
        <MutationNotice error={action.error} padded />
      </header>

      {friends.isPending ? (
        <section className="sheet" aria-busy="true">
          <div className="sheet__body">
            <SheetSkeleton rows={3} height={56} />
          </div>
        </section>
      ) : friends.isError ? (
        <section className="sheet">
          <Failure error={friends.error} onRetry={() => void friends.refetch()} />
        </section>
      ) : (
        <>
          {friends.data.incoming.length > 0 ? (
            <FriendSheet id="friends-incoming" title="Solicitudes recibidas">
              {friends.data.incoming.map(({ id, user }) => (
                <FriendRow key={id} user={user}>
                  <AppButton type="button" tone="pen" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.accept(id))}>
                    Aceptar
                  </AppButton>
                  <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.removeRequest(id))}>
                    Rechazar
                  </AppButton>
                </FriendRow>
              ))}
            </FriendSheet>
          ) : null}

          {friends.data.outgoing.length > 0 ? (
            <FriendSheet id="friends-outgoing" title="Solicitudes enviadas">
              {friends.data.outgoing.map(({ id, user }) => (
                <FriendRow key={id} user={user}>
                  <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.removeRequest(id))}>
                    Cancelar solicitud
                  </AppButton>
                </FriendRow>
              ))}
            </FriendSheet>
          ) : null}

          {friends.data.friends.length === 0 ? (
            <section className="sheet">
              <Blank icon={Users} title="Todavía no tienes amigos" />
            </section>
          ) : (
            <FriendSheet id="friends-list" title="Mis amigos">
              {friends.data.friends.map((user) => (
                <FriendRow key={user.id} user={user}>
                  <AppButton type="button" size="sm" disabled={busy} onClick={() => action.mutate(() => api.friends.remove(user.id))}>
                    Eliminar
                  </AppButton>
                </FriendRow>
              ))}
            </FriendSheet>
          )}
        </>
      )}
    </>
  );
}

function FriendSheet({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="sheet" aria-labelledby={id}>
      <div className="sheet__head">
        <h2 id={id} className="sheet-title grow">
          {title}
        </h2>
      </div>
      <div className="sheet__body">
        <ul className="friend-list">{children}</ul>
      </div>
    </section>
  );
}

function FriendRow({ user, children }: { user: FriendRef; children: ReactNode }) {
  return (
    <li className="friend-row">
      <Monogram name={user.displayName} color={user.avatarColor} />
      <div className="friend-row__name">
        <Link to={playerPath(user.id)}>{user.displayName}</Link>
        <span className="note note--faint">@{user.username}</span>
      </div>
      <div className="friend-actions">{children}</div>
    </li>
  );
}
