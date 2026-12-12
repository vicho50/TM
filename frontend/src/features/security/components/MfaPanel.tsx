import { AlertCircle, KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import type { MfaStatus } from '@/domain/types';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { useSubmit } from '../useSubmit';
import { BackupCodes } from './BackupCodes';
import { QrCode } from './QrCode';

interface MfaPanelProps {
  status: MfaStatus;
  /** Vuelve a leer el estado tras un cambio. */
  onChanged: () => void;
}

/** Activar, desactivar y regenerar códigos del segundo factor (spec 022, RF-1, RF-2, RF-6). */
export function MfaPanel({ status, onChanged }: MfaPanelProps) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const { error, submitting, run } = useSubmit();

  const clear = () => {
    setPassword('');
    setCode('');
  };

  const showCodes = (next: string[]) => {
    clear();
    setSetup(null);
    setCodes(next);
    onChanged();
  };

  if (codes !== null) return <BackupCodes codes={codes} onDone={() => setCodes(null)} />;

  const problem = error ? (
    <Notice tone="error" role="alert">
      <Icon as={AlertCircle} size={15} />
      {error}
    </Notice>
  ) : null;

  const passwordField = (
    <TextField
      label="Contraseña actual"
      type="password"
      autoComplete="current-password"
      value={password}
      onChange={(event) => setPassword(event.target.value)}
    />
  );
  const codeField = (
    <TextField
      label="Código"
      autoComplete="one-time-code"
      value={code}
      onChange={(event) => setCode(event.target.value)}
    />
  );

  if (status.enabled) {
    return (
      <form
        className="security__block"
        noValidate
        onSubmit={(event) =>
          void run(async () => showCodes((await api.mfa.regenerateCodes(password, code.trim())).backupCodes), event)
        }
      >
        <p className="note">
          Segundo factor activo. Te quedan {status.backupCodesLeft} códigos de respaldo.
        </p>
        {status.backupCodesLeft === 0 ? (
          <Notice tone="error" role="status">
            <Icon as={AlertCircle} size={15} />
            No te quedan códigos de respaldo: genera otros.
          </Notice>
        ) : null}
        {passwordField}
        {codeField}
        <div className="line">
          <AppButton type="submit" disabled={submitting}>
            {submitting ? <Spinner /> : <Icon as={KeyRound} size={14} />}
            Generar códigos nuevos
          </AppButton>
          <AppButton
            type="button"
            disabled={submitting}
            onClick={() =>
              void run(async () => {
                await api.mfa.disable(password, code.trim());
                clear();
                onChanged();
              })
            }
          >
            <Icon as={ShieldOff} size={14} />
            Desactivar
          </AppButton>
        </div>
        {problem}
      </form>
    );
  }

  if (!status.emailVerified) {
    return (
      <div className="security__block">
        <p className="note">Confirma tu correo para poder activar el segundo factor.</p>
      </div>
    );
  }

  if (setup === null) {
    return (
      <form
        className="security__block"
        noValidate
        onSubmit={(event) =>
          void run(async () => {
            setSetup(await api.mfa.setup(password));
            clear();
          }, event)
        }
      >
        <p className="note">
          Además de la contraseña, al entrar se pedirá un código de una aplicación de autenticación.
        </p>
        {passwordField}
        <div className="line">
          <AppButton type="submit" tone="pen" disabled={submitting}>
            {submitting ? <Spinner /> : <Icon as={ShieldCheck} size={14} />}
            Activar segundo factor
          </AppButton>
        </div>
        {problem}
      </form>
    );
  }

  return (
    <form
      className="security__block"
      noValidate
      onSubmit={(event) => void run(async () => showCodes((await api.mfa.enable(code.trim())).backupCodes), event)}
    >
      <p className="note">
        Escanea el código con tu aplicación de autenticación, o escribe la clave a mano, y confirma con
        el código de 6 dígitos que te muestre.
      </p>
      <QrCode value={setup.uri} label="Código QR para la aplicación de autenticación" />
      <p className="security__secret num">{setup.secret}</p>
      {codeField}
      <div className="line">
        <AppButton type="submit" tone="pen" disabled={submitting}>
          {submitting ? <Spinner /> : <Icon as={ShieldCheck} size={14} />}
          Confirmar
        </AppButton>
        <AppButton type="button" onClick={() => setSetup(null)}>
          Cancelar
        </AppButton>
      </div>
      {problem}
    </form>
  );
}
