import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { filterOptions, searchKey } from '../../utils/delivery';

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
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(
    () => filterOptions(options, query ?? ''),
    [options, query],
  );
  const message = error ?? hint;
  const optionId = (index: number) => `${id}-option-${index}`;

  function select(option: string) {
    onChange(option);
    setQuery(null);
    setOpen(false);
  }

  function move(delta: number) {
    if (!open) setOpen(true);
    const next = Math.max(0, Math.min(results.length - 1, active + delta));
    setActive(next);
    listRef.current
      ?.querySelector(`#${CSS.escape(optionId(next))}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        move(-1);
        break;
      case 'Enter':
        if (open && results[active]) {
          event.preventDefault();
          select(results[active]);
        }
        break;
      case 'Escape':
        if (open) {
          // Cierra solo la lista, no el modal que la contiene.
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setQuery(null);
        }
        break;
    }
  }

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
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            // Lo escrito que no es una opción no se guarda: vuelve al valor elegido.
            const exact = options.find(
              (o) => searchKey(o) === searchKey(query ?? ''),
            );
            if (query !== null && exact && exact !== value) onChange(exact);
            setQuery(null);
            setOpen(false);
            onBlur?.();
          }}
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
                select(option);
              }}
              onMouseEnter={() => setActive(index)}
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
