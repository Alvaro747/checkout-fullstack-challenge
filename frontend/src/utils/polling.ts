/** Espera entre consultas del estado: rápido al principio, luego más espaciado. */
const DELAYS_MS = [2000, 2000, 3000, 5000, 5000, 5000, 8000, 8000, 10000];

export const POLLING_TIMEOUT_MS = 60_000;

export const nextPollDelay = (attempt: number): number =>
  DELAYS_MS[Math.min(attempt, DELAYS_MS.length - 1)] ?? 10000;
