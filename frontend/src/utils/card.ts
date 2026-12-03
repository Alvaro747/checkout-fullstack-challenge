import type { MessageKey } from '../i18n';

/**
 * Reglas de la tarjeta: funciones puras, sin React ni red.
 * El número completo y el CVC solo existen en el formulario; nunca se guardan.
 */

export type CardBrand = 'VISA' | 'MASTERCARD';

export interface CardForm {
  number: string;
  expiry: string;
  cvc: string;
  holder: string;
  installments: number;
}

/** Cada error es una clave de texto (i18n). */
export type CardErrors = Partial<Record<keyof CardForm, MessageKey>>;

const MAX_INSTALLMENTS = 36;
const HOLDER = /^[A-Za-zÀ-ÖØ-öø-ÿ' .-]+$/;

export const digitsOnly = (value: string): string => value.replace(/\D/g, '');

/** VISA empieza por 4; MasterCard por 51–55 o 2221–2720. */
export function detectBrand(number: string): CardBrand | null {
  const digits = digitsOnly(number);
  if (digits.startsWith('4')) return 'VISA';
  const two = Number(digits.slice(0, 2));
  const four = Number(digits.slice(0, 4));
  if (
    (two >= 51 && two <= 55) ||
    (digits.length >= 4 && four >= 2221 && four <= 2720)
  ) {
    return 'MASTERCARD';
  }
  return null;
}

const LENGTHS: Record<CardBrand, number[]> = {
  VISA: [13, 16, 19],
  MASTERCARD: [16],
};

export const maxCardLength = (brand: CardBrand | null): number =>
  brand === 'MASTERCARD' ? 16 : 19;

/** Algoritmo de Luhn: detecta errores de digitación en el número. */
export function isValidLuhn(number: string): boolean {
  const digits = digitsOnly(number);
  if (digits.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** Vista previa: lo escrito más relleno con puntos, en grupos de 4 («4242 •••• •••• ••••»). */
export function previewNumber(value: string): string {
  const digits = digitsOnly(value);
  return digits
    .padEnd(Math.max(16, digits.length), '•')
    .replace(/(.{4})(?=.)/g, '$1 ');
}

/** «4242424242424242» → «4242 4242 4242 4242». */
export function formatCardNumber(value: string): string {
  const digits = digitsOnly(value).slice(0, maxCardLength(detectBrand(value)));
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** Agrega la barra mientras se escribe: «082» → «08/2». */
export function formatExpiry(value: string): string {
  const digits = digitsOnly(value).slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
}

export function parseExpiry(
  value: string,
): { month: string; year: string } | null {
  const match = /^(\d{2})\/(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, month, year] = match as unknown as [string, string, string];
  return Number(month) >= 1 && Number(month) <= 12 ? { month, year } : null;
}

export const lastFour = (number: string): string =>
  digitsOnly(number).slice(-4);

/** «VISA •••• 4242»; sin marca conocida usa el texto genérico (traducido) que se le pase. */
export const maskedCard = (
  brand: string | null,
  last4: string,
  fallback: string,
): string => `${brand ?? fallback} •••• ${last4}`;

function numberError(number: string): MessageKey | undefined {
  const digits = digitsOnly(number);
  if (!digits) return 'validation.cardNumberRequired';
  const brand = detectBrand(digits);
  if (!brand) return 'validation.cardBrand';
  if (!LENGTHS[brand].includes(digits.length))
    return 'validation.cardIncomplete';
  if (!isValidLuhn(digits)) return 'validation.cardLuhn';
  return undefined;
}

function expiryError(expiry: string, now: Date): MessageKey | undefined {
  if (!expiry) return 'validation.expiryRequired';
  const parsed = parseExpiry(expiry);
  if (!parsed) return 'validation.expiryFormat';
  const year = 2000 + Number(parsed.year);
  const month = Number(parsed.month);
  const current = now.getFullYear() * 12 + now.getMonth() + 1;
  const value = year * 12 + month;
  if (value < current) return 'validation.expired';
  if (year > now.getFullYear() + 20) return 'validation.expiryYear';
  return undefined;
}

function holderError(holder: string): MessageKey | undefined {
  const name = holder.trim().replace(/\s+/g, ' ');
  if (name.length < 5) return 'validation.holderRequired';
  if (name.length > 80) return 'validation.holderTooLong';
  if (!HOLDER.test(name)) return 'validation.lettersOnly';
  return undefined;
}

export function validateCard(
  form: CardForm,
  now: Date = new Date(),
): CardErrors {
  const errors: CardErrors = {
    number: numberError(form.number),
    expiry: expiryError(form.expiry, now),
    cvc: /^\d{3}$/.test(form.cvc) ? undefined : 'validation.cvc',
    holder: holderError(form.holder),
    installments:
      Number.isInteger(form.installments) &&
      form.installments >= 1 &&
      form.installments <= MAX_INSTALLMENTS
        ? undefined
        : 'validation.installments',
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  );
}
