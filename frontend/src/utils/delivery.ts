import type { Department } from '../types';

/**
 * Datos de entrega: las mismas reglas que valida el backend (DTOs), para avisar antes de enviar.
 * El departamento y la ciudad solo pueden ser de la DIVIPOLA (GET /locations).
 */

export interface DeliveryForm {
  fullName: string;
  email: string;
  phoneNumber: string;
  addressLine: string;
  city: string;
  region: string;
  acceptTerms: boolean;
  acceptPersonalData: boolean;
}

export type DeliveryErrors = Partial<Record<keyof DeliveryForm, string>>;

export const EMPTY_DELIVERY: DeliveryForm = {
  fullName: '',
  email: '',
  phoneNumber: '',
  addressLine: '',
  city: '',
  region: '',
  acceptTerms: false,
  acceptPersonalData: false,
};

const PERSON_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ' .-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const normalizeSpaces = (value: string): string =>
  value.trim().replace(/\s+/g, ' ');
export const phoneDigits = (value: string): string =>
  value.replace(/[\s-]/g, '');

function text(
  value: string,
  min: number,
  max: number,
  pattern: RegExp | null,
  messages: { empty: string; pattern?: string },
): string | undefined {
  const clean = normalizeSpaces(value);
  if (clean.length < min) return messages.empty;
  if (clean.length > max) return `Máximo ${max} caracteres.`;
  if (pattern && !pattern.test(clean)) return messages.pattern;
  return undefined;
}

/** Para buscar sin importar tildes ni mayúsculas: «Bogota» encuentra «Bogotá, D.C.». */
export const searchKey = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Las que empiezan por lo escrito van primero; luego las que lo contienen. */
export function filterOptions(
  options: readonly string[],
  query: string,
): string[] {
  const key = searchKey(query);
  if (!key) return [...options];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const option of options) {
    const optionKey = searchKey(option);
    if (optionKey.startsWith(key)) starts.push(option);
    else if (optionKey.includes(key)) contains.push(option);
  }
  return [...starts, ...contains];
}

export const citiesOf = (
  departments: readonly Department[],
  region: string,
): string[] =>
  departments.find((d) => d.name === region)?.cities.map((c) => c.name) ?? [];

/** «Medellín, Antioquia»; en Bogotá la ciudad y el departamento se llaman igual. */
export const placeLabel = (city: string, region: string): string =>
  city === region ? city : `${city}, ${region}`;

export function validateDelivery(
  form: DeliveryForm,
  departments: readonly Department[],
): DeliveryErrors {
  const regionValid = departments.some((d) => d.name === form.region);
  const email = form.email.trim().toLowerCase();
  const errors: DeliveryErrors = {
    fullName: text(form.fullName, 3, 80, PERSON_NAME, {
      empty: 'Escribe el nombre de quien recibe.',
      pattern: 'Usa solo letras y espacios.',
    }),
    email: !email
      ? 'Escribe tu email.'
      : EMAIL.test(email) && email.length <= 254
        ? undefined
        : 'Revisa el email, por ejemplo ana@correo.co.',
    phoneNumber: /^3\d{9}$/.test(phoneDigits(form.phoneNumber))
      ? undefined
      : 'Celular de 10 dígitos que empiece por 3.',
    addressLine: text(form.addressLine, 5, 120, null, {
      empty: 'Escribe la dirección completa.',
    }),
    region: regionValid ? undefined : 'Elige el departamento de la lista.',
    city: !regionValid
      ? 'Primero elige el departamento.'
      : citiesOf(departments, form.region).includes(form.city)
        ? undefined
        : 'Elige la ciudad de la lista.',
    acceptTerms: form.acceptTerms
      ? undefined
      : 'Debes aceptar el reglamento para pagar.',
    acceptPersonalData: form.acceptPersonalData
      ? undefined
      : 'Debes autorizar el tratamiento de datos para pagar.',
  };
  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message !== undefined),
  );
}

/** Cuerpo de POST /transactions con los datos ya normalizados. */
export function toTransactionBody(
  productId: string,
  quantity: number,
  form: DeliveryForm,
) {
  return {
    productId,
    quantity,
    customer: {
      email: form.email.trim().toLowerCase(),
      fullName: normalizeSpaces(form.fullName),
      phoneNumber: phoneDigits(form.phoneNumber),
    },
    delivery: {
      addressLine: normalizeSpaces(form.addressLine),
      city: form.city,
      region: form.region,
    },
  };
}
