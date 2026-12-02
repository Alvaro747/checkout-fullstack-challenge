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
  return (
    <div className="qty" role="group" aria-labelledby="qty-label">
      <div className="qty__text">
        <span id="qty-label" className="qty__label">
          Cantidad
        </span>
        <span className="qty__hint">Máximo {max}</span>
      </div>
      <div className="qty__controls">
        <button
          type="button"
          className="qty__btn"
          aria-label="Quitar una unidad"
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
          aria-label="Agregar una unidad"
          disabled={disabled || value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
