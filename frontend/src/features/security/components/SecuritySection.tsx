import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/providers/queryKeys';
import { useSessionUserId } from '@/features/auth/useSessionUserId';
import { api } from '@/services/api';
import { Failure, SheetSkeleton } from '@/shared/components/States';
import { EmailChangeForm } from './EmailChangeForm';
import { MfaPanel } from './MfaPanel';
import { PasswordChangeForm } from './PasswordChangeForm';
import { UsernameForm } from './UsernameForm';
import './securitySection.css';

/** Sección «Seguridad» de Configuración: acceso (spec 027), correo y segundo factor (spec 022). */
export function SecuritySection({ email, username }: { email: string; username: string }) {
  const userId = useSessionUserId();
  const queryClient = useQueryClient();
  const mfa = useQuery({
    queryKey: queryKeys.mfaStatus(userId),
    queryFn: () => api.mfa.status(),
    enabled: userId !== null,
  });
  // Sin envío de correos no se puede confirmar un correo nuevo (spec 021, RF-13).
  const mail = useQuery({ queryKey: queryKeys.emailStatus, queryFn: () => api.email.status() });

  return (
    <div className="security">
      <section className="sheet">
        <div className="sheet__head">
          <h2 className="sheet-title">Nombre de usuario</h2>
        </div>
        <UsernameForm current={username} />
      </section>

      <section className="sheet">
        <div className="sheet__head">
          <h2 className="sheet-title">Contraseña</h2>
        </div>
        <PasswordChangeForm needsCode={mfa.data?.enabled === true} />
      </section>

      {mail.data?.available ? (
        <section className="sheet">
          <div className="sheet__head">
            <h2 className="sheet-title">Correo</h2>
          </div>
          <EmailChangeForm currentEmail={email} needsCode={mfa.data?.enabled === true} />
        </section>
      ) : null}

      <section className="sheet">
        <div className="sheet__head">
          <h2 className="sheet-title">Segundo factor</h2>
        </div>
        <div className="sheet__body">
          {mfa.isPending ? (
            <SheetSkeleton rows={2} height={40} />
          ) : mfa.isError ? (
            <Failure error={mfa.error} onRetry={() => mfa.refetch()} />
          ) : (
            <MfaPanel
              status={mfa.data}
              onChanged={() => void queryClient.invalidateQueries({ queryKey: queryKeys.mfaStatus(userId) })}
            />
          )}
        </div>
      </section>
    </div>
  );
}
