import { useT } from '../../i18n';

const INSTALLMENTS = [1, 2, 3, 6, 12, 24, 36];

/** Número de cuotas (la pasarela acepta de 1 a 36). */
export function InstallmentsSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useT();
  return (
    <div className="field">
      <label className="field__label" htmlFor="installments">
        {t('card.installments')}
      </label>
      <div className="field__control">
        <select
          id="installments"
          className="field__input"
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {INSTALLMENTS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
