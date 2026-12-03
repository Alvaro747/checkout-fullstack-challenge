import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { filterOptions, searchKey } from '../../utils/places';

interface Options {
  id: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
}

/**
 * Estado y teclado del combobox (ARIA 1.2): qué se escribió, si la lista está abierta y qué
 * opción está activa. El componente solo dibuja.
 */
export function useCombobox({ id, options, value, onChange, onBlur }: Options) {
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const results = useMemo(
    () => filterOptions(options, query ?? ''),
    [options, query],
  );
  const optionId = (index: number) => `${id}-option-${index}`;

  function select(option: string) {
    onChange(option);
    setQuery(null);
    setOpen(false);
  }

  function move(delta: number) {
    setOpen(true);
    const next = Math.max(0, Math.min(results.length - 1, active + delta));
    setActive(next);
    listRef.current
      ?.querySelector(`#${CSS.escape(optionId(next))}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        move(event.key === 'ArrowDown' ? 1 : -1);
        return;
      case 'Enter':
        if (open && results[active]) {
          event.preventDefault();
          select(results[active]);
        }
        return;
      case 'Escape':
        if (open) {
          // Cierra solo la lista, no el modal que la contiene.
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setQuery(null);
        }
    }
  }

  /** Lo escrito que no es una opción no se guarda: vuelve al valor elegido. */
  function onInputBlur() {
    const exact = options.find(
      (option) => searchKey(option) === searchKey(query ?? ''),
    );
    if (query !== null && exact && exact !== value) onChange(exact);
    setQuery(null);
    setOpen(false);
    onBlur?.();
  }

  function onType(text: string) {
    setQuery(text);
    setActive(0);
    setOpen(true);
  }

  return {
    query,
    open,
    active,
    results,
    listRef,
    optionId,
    setActive,
    show: () => setOpen(true),
    select,
    onKeyDown,
    onInputBlur,
    onType,
  };
}
