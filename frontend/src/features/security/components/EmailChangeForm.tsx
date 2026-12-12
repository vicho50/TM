import { AlertCircle, Info, Mail } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { SENDING_TEXT } from '@/shared/utils/copy';
import { useSubmit } from '../useSubmit';

/** Cambio de correo (spec 022, RF-8): el correo cambia al confirmar el enlace que llega al nuevo. */
export function EmailChangeForm({ currentEmail, needsCode }: { currentEmail: string; needsCode: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const { error, submitting, run } = useSubmit();

  return (
    <form
      className="sheet__body prefs__form"
      noValidate
      onSubmit={(event) =>
        void run(async () => {
          setSent(null);
          const result = await api.email.change(email.trim(), password, code.trim());
          setSent(result.message);
          setPassword('');
          setCode('');
        }, event)
      }
    >
      <p className="note">
        Tu correo actual es <strong>{currentEmail}</strong>.
      </p>
      <TextField
        label="Correo nuevo"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <TextField
        label="Tu contraseña"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
      />
      {needsCode ? (
        <TextField
          label="Código del segundo factor"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      ) : null}
      <div className="line">
        <AppButton type="submit" disabled={submitting}>
          {submitting ? <Spinner /> : <Icon as={Mail} size={14} />}
          {submitting ? SENDING_TEXT : 'Cambiar correo'}
        </AppButton>
      </div>
      {error ? (
        <Notice tone="error" role="alert">
          <Icon as={AlertCircle} size={15} />
          {error}
        </Notice>
      ) : null}
      {sent ? (
        <Notice tone="pen" role="status">
          <Icon as={Info} size={15} />
          {sent}
        </Notice>
      ) : null}
    </form>
  );
}
