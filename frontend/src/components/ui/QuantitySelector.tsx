import { useT } from '../../i18n';
interface QuantitySelectorProps {
  value: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** Botones de 44 px: «−» se deshabilita en 1 y «+» al llegar al máximo. */
export function QuantitySelector({
  value,
  max,
  onChange,
  disabled,
}: QuantitySelectorProps) {
  const { t } = useT();
  return (
    <div className="qty" role="group" aria-labelledby="qty-label">
      <div className="qty__text">
        <span id="qty-label" className="qty__label">
          {t('quantity.label')}
        </span>
        <span className="qty__hint">{t('quantity.max', { count: max })}</span>
      </div>
      <div className="qty__controls">
        <button
          type="button"
          className="qty__btn"
          aria-label={t('quantity.less')}
          disabled={disabled || value <= 1}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <output className="qty__value mono" aria-live="polite">
          {value}
        </output>
        <button
          type="button"
          className="qty__btn"
          aria-label={t('quantity.more')}
          disabled={disabled || value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
