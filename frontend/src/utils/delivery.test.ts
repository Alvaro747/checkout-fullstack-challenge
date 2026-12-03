import { es } from '../i18n/es';
import { delivery, departments } from '../test/fixtures';
import {
  normalizeSpaces,
  phoneDigits,
  toTransactionBody,
  validateDelivery,
  type DeliveryForm,
} from './delivery';

describe('validateDelivery', () => {
  it('has no errors for valid data', () => {
    expect(validateDelivery(delivery, departments)).toEqual({});
  });

  it.each<[Partial<DeliveryForm>, keyof DeliveryForm, string]>([
    [{ fullName: 'Al' }, 'fullName', 'Escribe el nombre de quien recibe.'],
    [{ fullName: 'Ana <script>' }, 'fullName', 'Usa solo letras y espacios.'],
    [{ fullName: 'A'.repeat(81) }, 'fullName', 'Es demasiado largo.'],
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
    [{ region: '' }, 'region', 'Elige el departamento de la lista.'],
    [{ region: 'antioquia' }, 'region', 'Elige el departamento de la lista.'],
    [{ region: 'Cundinamarca' }, 'city', 'Primero elige el departamento.'],
    [{ city: '' }, 'city', 'Elige la ciudad de la lista.'],
    [{ city: 'Cali' }, 'city', 'Elige la ciudad de la lista.'],
    [{ city: 'Medellin' }, 'city', 'Elige la ciudad de la lista.'],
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
    expect(
      es[validateDelivery({ ...delivery, ...change }, departments)[field]!],
    ).toBe(message);
  });

  it('rejects any place while the list is not loaded', () => {
    expect(validateDelivery(delivery, [])).toMatchObject({
      region: 'validation.region',
      city: 'validation.regionFirst',
    });
  });

  it('accepts a phone with spaces or dashes and an uppercase email', () => {
    expect(
      validateDelivery(
        { ...delivery, phoneNumber: '300-123-4567', email: ' ANA@Correo.CO ' },
        departments,
      ),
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
        city: 'Medellín',
        region: 'Antioquia',
      },
    });
  });

  it('exposes the normalizers', () => {
    expect(normalizeSpaces('  a   b ')).toBe('a b');
    expect(phoneDigits('300 123-45')).toBe('30012345');
  });
});
