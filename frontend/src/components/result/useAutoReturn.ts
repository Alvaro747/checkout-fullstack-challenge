import { useEffect, useState } from 'react';

/** Tras un pago aprobado se vuelve solo al producto (paso 5 del PDF), salvo que el usuario se quede. */
const AUTO_RETURN_SECONDS = 10;

export function useAutoReturn(enabled: boolean, onReturn: () => void) {
  const [seconds, setSeconds] = useState(AUTO_RETURN_SECONDS);
  const [active, setActive] = useState(enabled);
  useEffect(() => {
    if (!active) return;
    if (seconds <= 0) {
      onReturn();
      return;
    }
    const timer = setTimeout(() => setSeconds((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [active, seconds, onReturn]);
  return { active, seconds, stop: () => setActive(false) };
}
