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

export type CardErrors = Partial<Record<keyof CardForm, string>>;

export const MAX_INSTALLMENTS = 36;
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

export const maskedNumber = (brand: CardBrand | null, last4: string): string =>
  `${brand ?? 'Tarjeta'} •••• ${last4}`;

function numberError(number: string): string | undefined {
  const digits = digitsOnly(number);
  if (!digits) return 'Ingresa el número de la tarjeta.';
  const brand = detectBrand(digits);
  if (!brand) return 'Solo aceptamos VISA y MasterCard.';
  if (!LENGTHS[brand].includes(digits.length))
    return 'El número está incompleto.';
  if (!isValidLuhn(digits)) return 'Revisa el número: no es válido.';
  return undefined;
}

function expiryError(expiry: string, now: Date): string | undefined {
  if (!expiry) return 'Ingresa la fecha de vencimiento.';
  const parsed = parseExpiry(expiry);
  if (!parsed) return 'Usa el formato MM/AA.';
  const year = 2000 + Number(parsed.year);
  const month = Number(parsed.month);
  const current = now.getFullYear() * 12 + now.getMonth() + 1;
  const value = year * 12 + month;
  if (value < current) return 'La tarjeta está vencida.';
  if (year > now.getFullYear() + 20) return 'Revisa el año de vencimiento.';
  return undefined;
}

function holderError(holder: string): string | undefined {
  const name = holder.trim().replace(/\s+/g, ' ');
  if (name.length < 5) return 'Escribe el nombre como aparece en la tarjeta.';
  if (name.length > 80) return 'El nombre es demasiado largo.';
  if (!HOLDER.test(name)) return 'Usa solo letras y espacios.';
  return undefined;
}

export function validateCard(
  form: CardForm,
  now: Date = new Date(),
): CardErrors {
  const errors: CardErrors = {
    number: numberError(form.number),
    expiry: expiryError(form.expiry, now),
    cvc: /^\d{3}$/.test(form.cvc) ? undefined : 'El CVC tiene 3 dígitos.',
    holder: holderError(form.holder),
    installments:
      Number.isInteger(form.installments) &&
      form.installments >= 1 &&
      form.installments <= MAX_INSTALLMENTS
        ? undefined
        : `Elige entre 1 y ${MAX_INSTALLMENTS} cuotas.`,
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  );
}
