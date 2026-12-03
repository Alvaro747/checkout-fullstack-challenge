import { useId } from 'react';
import { useCombobox } from './useCombobox';

interface ComboboxProps {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string;
  hint?: string;
  disabled?: boolean;
  placeholder?: string;
  name?: string;
  autoComplete?: string;
  /** Texto cuando nada coincide con lo escrito (viene traducido de afuera). */
  noResults?: (query: string) => string;
}

/**
 * Campo con búsqueda que solo acepta valores de la lista (patrón combobox de ARIA 1.2).
 * Se escribe para filtrar (sin importar tildes ni mayúsculas) y se elige con clic, toque o Enter;
 * al salir sin elegir, el texto vuelve al último valor válido.
 */
export function Combobox({
  label,
  options,
  value,
  onChange,
  onBlur,
  error,
  hint,
  disabled,
  placeholder,
  name,
  autoComplete = 'off',
  noResults = (query) => `«${query}»: 0`,
}: ComboboxProps) {
  const id = useId();
  const listId = `${id}-list`;
  const messageId = `${id}-message`;
  const combobox = useCombobox({ id, options, value, onChange, onBlur });
  const { query, open, active, results, listRef, optionId } = combobox;
  const message = error ?? hint;

  const expanded = open && !disabled;

  return (
    <div className={`field combobox${error ? ' field--error' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="field__control">
        <input
          id={id}
          name={name}
          className="field__input combobox__input"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            expanded && results[active] ? optionId(active) : undefined
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          value={query ?? value}
          onFocus={combobox.show}
          onClick={combobox.show}
          onChange={(event) => combobox.onType(event.target.value)}
          onKeyDown={combobox.onKeyDown}
          onBlur={combobox.onInputBlur}
        />
        <span className="combobox__chevron" aria-hidden="true">
          ▾
        </span>
      </div>
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={label}
        className="combobox__list"
        hidden={!expanded}
      >
        {expanded && results.length === 0 && (
          <li className="combobox__empty" role="presentation">
            {noResults(query ?? '')}
          </li>
        )}
        {expanded &&
          results.map((option, index) => (
            <li
              key={option}
              id={optionId(index)}
              role="option"
              aria-selected={option === value}
              className={`combobox__option${index === active ? ' combobox__option--active' : ''}`}
              // mousedown en vez de click: se elige antes de que el input pierda el foco.
              onMouseDown={(event) => {
                event.preventDefault();
                combobox.select(option);
              }}
              onMouseEnter={() => combobox.setActive(index)}
            >
              {option}
            </li>
          ))}
      </ul>
      {message && (
        <p
          id={messageId}
          className="field__message"
          role={error ? 'alert' : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
}
