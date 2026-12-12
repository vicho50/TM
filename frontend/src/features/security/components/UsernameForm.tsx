import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Info, Save } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { SENDING_TEXT } from '@/shared/utils/copy';
import { useSubmit } from '../useSubmit';

/** Cambio del nombre de usuario (spec 027, RF-4, RF-5, RF-10). */
export function UsernameForm({ current }: { current: string }) {
  const { setUser } = useAuth();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(current);
  const [done, setDone] = useState(false);
  const { error, submitting, run } = useSubmit();

  return (
    <form
      className="sheet__body prefs__form"
      noValidate
      onSubmit={(event) =>
        void run(async () => {
          setDone(false);
          const user = await api.profile.changeUsername(username.trim());
          setUser(user);
          setUsername(user.username);
          setDone(true);
          // Listas y fichas ya leídas pueden mostrar el nombre anterior.
          await queryClient.invalidateQueries();
        }, event)
      }
    >
      <TextField
        label="Nombre de usuario"
        autoComplete="username"
        hint="Se puede cambiar una vez cada 30 días."
        value={username}
        onChange={(event) => setUsername(event.target.value)}
      />
      <div className="line">
        <AppButton type="submit" disabled={submitting || username.trim() === current}>
          {submitting ? <Spinner /> : <Icon as={Save} size={14} />}
          {submitting ? SENDING_TEXT : 'Cambiar nombre de usuario'}
        </AppButton>
      </div>
      {error ? (
        <Notice tone="error" role="alert">
          <Icon as={AlertCircle} size={15} />
          {error}
        </Notice>
      ) : null}
      {done ? (
        <Notice tone="pen" role="status">
          <Icon as={Info} size={15} />
          Tu nombre de usuario quedó guardado.
        </Notice>
      ) : null}
    </form>
  );
}
