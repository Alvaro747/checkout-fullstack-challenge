import type { Transaction } from '../../types';
import { maskedCard } from '../../utils/card';

/** Estados que se muestran en la pantalla de resultado. */
export type FinalStatus = Exclude<Transaction['status'], 'PENDING'>;

/** Hora con segundos en el formato del idioma: «21:04:12». */
export const clockTime = (date: Date, locale: string): string =>
  date.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

/** «VISA •••• 4242», o null si la pasarela aún no informó la tarjeta. */
export const cardLabel = (tx: Transaction, fallback: string): string | null =>
  tx.card ? maskedCard(tx.card.brand, tx.card.lastFour, fallback) : null;
