import { useCallback, useState } from 'react';
import { useT, type MessageKey } from '../i18n';

/**
 * Errores de un formulario que se muestran solo cuando el campo ya se visitó (al salir de él),
 * traducidos. Lo comparten el formulario de la tarjeta y el de la entrega.
 */
export function useFieldErrors<Field extends string>(
  errors: Partial<Record<Field, MessageKey>>,
) {
  const { t } = useT();
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});

  const touch = useCallback(
    (field: Field) => () =>
      setTouched((current) => ({ ...current, [field]: true })),
    [],
  );

  /** Marca todos los campos (al intentar enviar), para mostrar lo que falte. */
  const touchAll = useCallback(
    (fields: readonly Field[]) =>
      setTouched(
        Object.fromEntries(fields.map((field) => [field, true])) as Record<
          Field,
          boolean
        >,
      ),
    [],
  );

  const errorOf = (field: Field): string | undefined => {
    const key = touched[field] ? errors[field] : undefined;
    return key && t(key);
  };

  return {
    errorOf,
    touch,
    touchAll,
    valid: Object.keys(errors).length === 0,
  };
}
