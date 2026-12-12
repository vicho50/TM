import { AlertCircle, Info, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/services/api';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';
import { Notice } from '@/shared/components/Notice';
import { Spinner } from '@/shared/components/Spinner';
import { TextField } from '@/shared/components/TextField';
import { SENDING_TEXT } from '@/shared/utils/copy';
import { isValid, validPassword, type FieldErrors } from '@/shared/utils/validation';
import { useSubmit } from '../useSubmit';

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  code: string;
}

const EMPTY: PasswordForm = { currentPassword: '', newPassword: '', confirmPassword: '', code: '' };

/** Cambio de contraseña con la sesión abierta (spec 027, RF-1 a RF-3, RF-9). */
export function PasswordChangeForm({ needsCode }: { needsCode: boolean }) {
  const [form, setForm] = useState<PasswordForm>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<PasswordForm>>({});
  const [done, setDone] = useState(false);
  const { error, submitting, run } = useSubmit();

  const update = (field: keyof PasswordForm) => (event: { target: { value: string } }) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const submit = async () => {
    setDone(false);
    const nextErrors: FieldErrors<PasswordForm> = {
      currentPassword: form.currentPassword === '' ? 'Escribe tu contraseña actual.' : undefined,
      newPassword: validPassword(form.newPassword),
      confirmPassword: form.confirmPassword === form.newPassword ? undefined : 'Las contraseñas no coinciden.',
    };
    setErrors(nextErrors);
    if (!isValid(nextErrors)) return;
    await api.password.change(form.currentPassword, form.newPassword, form.code.trim());
    setForm(EMPTY);
    setDone(true);
  };

  return (
    <form className="sheet__body prefs__form" noValidate onSubmit={(event) => void run(submit, event)}>
      <TextField
        label="Contraseña actual"
        type="password"
        autoComplete="current-password"
        value={form.currentPassword}
        onChange={update('currentPassword')}
        error={errors.currentPassword}
      />
      <TextField
        label="Contraseña nueva"
        type="password"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
        value={form.newPassword}
        onChange={update('newPassword')}
        error={errors.newPassword}
      />
      <TextField
        label="Repite la contraseña nueva"
        type="password"
        autoComplete="new-password"
        value={form.confirmPassword}
        onChange={update('confirmPassword')}
        error={errors.confirmPassword}
      />
      {needsCode ? (
        <TextField
          label="Código del segundo factor"
          autoComplete="one-time-code"
          value={form.code}
          onChange={update('code')}
        />
      ) : null}
      <div className="line">
        <AppButton type="submit" disabled={submitting}>
          {submitting ? <Spinner /> : <Icon as={KeyRound} size={14} />}
          {submitting ? SENDING_TEXT : 'Cambiar contraseña'}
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
          Tu contraseña cambió. Las demás sesiones se cerraron.
        </Notice>
      ) : null}
    </form>
  );
}
