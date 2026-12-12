import { Check } from 'lucide-react';
import { AppButton } from '@/shared/components/AppButton';
import { Icon } from '@/shared/components/Icon';

/** Códigos de respaldo recién creados: se muestran una sola vez (spec 022, RF-2). */
export function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="security__block">
      <p className="note">
        Guarda estos códigos en un lugar seguro. No se vuelven a mostrar y cada uno sirve una vez.
      </p>
      <ul className="security__codes num">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="line">
        <AppButton type="button" tone="pen" onClick={onDone}>
          <Icon as={Check} size={14} />
          Ya los guardé
        </AppButton>
      </div>
    </div>
  );
}
