import { delivery } from '../test/fixtures';
import {
  normalizeSpaces,
  phoneDigits,
  toTransactionBody,
  validateDelivery,
  type DeliveryForm,
} from './delivery';

describe('validateDelivery', () => {
  it('has no errors for valid data', () => {
    expect(validateDelivery(delivery)).toEqual({});
  });

  it.each<[Partial<DeliveryForm>, keyof DeliveryForm, string]>([
    [{ fullName: 'Al' }, 'fullName', 'Escribe el nombre de quien recibe.'],
    [{ fullName: 'Ana <script>' }, 'fullName', 'Usa solo letras y espacios.'],
    [{ fullName: 'A'.repeat(81) }, 'fullName', 'Máximo 80 caracteres.'],
    [{ email: '' }, 'email', 'Escribe tu email.'],
    [
      { email: 'ana@correo' },
      'email',
      'Revisa el email, por ejemplo ana@correo.co.',
    ],
    [
      { phoneNumber: '2001234567' },
      'phoneNumber',
      'Celular de 10 dígitos que empiece por 3.',
    ],
    [
      { phoneNumber: '300 123' },
      'phoneNumber',
      'Celular de 10 dígitos que empiece por 3.',
    ],
    [{ addressLine: 'Cl 1' }, 'addressLine', 'Escribe la dirección completa.'],
    [{ city: 'B' }, 'city', 'Escribe la ciudad.'],
    [{ city: 'Bogotá 123' }, 'city', 'Usa solo letras y espacios.'],
    [{ region: '' }, 'region', 'Escribe el departamento.'],
    [{ region: 'Cund1' }, 'region', 'Usa solo letras y espacios.'],
    [
      { acceptTerms: false },
      'acceptTerms',
      'Debes aceptar el reglamento para pagar.',
    ],
    [
      { acceptPersonalData: false },
      'acceptPersonalData',
      'Debes autorizar el tratamiento de datos para pagar.',
    ],
  ])('%j → %s', (change, field, message) => {
    expect(validateDelivery({ ...delivery, ...change })[field]).toBe(message);
  });

  it('accepts a phone with spaces or dashes and an uppercase email', () => {
    expect(
      validateDelivery({
        ...delivery,
        phoneNumber: '300-123-4567',
        email: ' ANA@Correo.CO ',
      }),
    ).toEqual({});
  });
});

describe('toTransactionBody', () => {
  it('normalizes what the API receives', () => {
    expect(
      toTransactionBody('p1', 2, {
        ...delivery,
        fullName: '  Ana   Gómez ',
        email: ' ANA@Correo.co',
        phoneNumber: '300 123-4567',
        city: ' Bogotá ',
      }),
    ).toEqual({
      productId: 'p1',
      quantity: 2,
      customer: {
        email: 'ana@correo.co',
        fullName: 'Ana Gómez',
        phoneNumber: '3001234567',
      },
      delivery: {
        addressLine: 'Cl. 10 #5-20, apto 301',
        city: 'Bogotá',
        region: 'Cundinamarca',
      },
    });
  });

  it('exposes the normalizers', () => {
    expect(normalizeSpaces('  a   b ')).toBe('a b');
    expect(phoneDigits('300 123-45')).toBe('30012345');
  });
});
