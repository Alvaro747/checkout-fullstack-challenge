import { es } from '../i18n/es';
import {
  detectBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  isValidLuhn,
  lastFour,
  maskedCard,
  maxCardLength,
  parseExpiry,
  previewNumber,
  validateCard,
  type CardForm,
} from './card';

const NOW = new Date(2026, 11, 2); // 2 dic 2026
const valid: CardForm = {
  number: '4242 4242 4242 4242',
  expiry: '08/28',
  cvc: '123',
  holder: 'Ana Gómez',
  installments: 1,
};

describe('detectBrand', () => {
  it.each([
    ['4242424242424242', 'VISA'],
    ['4', 'VISA'],
    ['5555555555554444', 'MASTERCARD'],
    ['5105105105105100', 'MASTERCARD'],
    ['2221000000000009', 'MASTERCARD'],
    ['2720999999999996', 'MASTERCARD'],
    ['2721000000000000', null],
    ['222', null],
    ['378282246310005', null],
    ['', null],
  ])('%s → %s', (number, brand) => {
    expect(detectBrand(number)).toBe(brand);
  });
});

describe('isValidLuhn', () => {
  it('accepts valid numbers and rejects typos or short input', () => {
    expect(isValidLuhn('4242 4242 4242 4242')).toBe(true);
    expect(isValidLuhn('5555555555554444')).toBe(true);
    expect(isValidLuhn('4242424242424241')).toBe(false);
    expect(isValidLuhn('42424242')).toBe(false);
  });
});

describe('formatting', () => {
  it('groups the number in fours and limits it by brand', () => {
    expect(formatCardNumber('4242424242424242')).toBe('4242 4242 4242 4242');
    expect(formatCardNumber('4242-4242')).toBe('4242 4242');
    expect(formatCardNumber('55555555555544449999')).toBe(
      '5555 5555 5555 4444',
    );
    expect(maxCardLength('VISA')).toBe(19);
    expect(maxCardLength(null)).toBe(19);
  });

  it('pads the preview with dots in groups of four', () => {
    expect(previewNumber('')).toBe('•••• •••• •••• ••••');
    expect(previewNumber('4242 42')).toBe('4242 42•• •••• ••••');
    expect(previewNumber('4242424242424242123')).toBe(
      '4242 4242 4242 4242 123',
    );
  });

  it('adds the slash to the expiry while typing', () => {
    expect(formatExpiry('0')).toBe('0');
    expect(formatExpiry('08')).toBe('08');
    expect(formatExpiry('082')).toBe('08/2');
    expect(formatExpiry('08/289')).toBe('08/28');
  });

  it('parses only valid MM/AA dates', () => {
    expect(parseExpiry('08/28')).toEqual({ month: '08', year: '28' });
    expect(parseExpiry('13/28')).toBeNull();
    expect(parseExpiry('00/28')).toBeNull();
    expect(parseExpiry('0828')).toBeNull();
  });

  it('keeps only digits, the last four and a masked label', () => {
    expect(digitsOnly('42 42-a')).toBe('4242');
    expect(lastFour('4242 4242 4242 1234')).toBe('1234');
    expect(maskedCard('VISA', '4242', 'Tarjeta')).toBe('VISA •••• 4242');
    expect(maskedCard(null, '4242', 'Card')).toBe('Card •••• 4242');
  });
});

describe('validateCard', () => {
  it('has no errors for a valid card', () => {
    expect(validateCard(valid, NOW)).toEqual({});
  });

  it('uses the current date by default', () => {
    expect(validateCard({ ...valid, expiry: '01/99' })).toEqual({
      expiry: 'validation.expiryYear',
    });
  });

  it.each<[Partial<CardForm>, keyof CardForm, string]>([
    [{ number: '' }, 'number', 'Ingresa el número de la tarjeta.'],
    [
      { number: '3782 822463 10005' },
      'number',
      'Solo aceptamos VISA y MasterCard.',
    ],
    [{ number: '4242 4242' }, 'number', 'El número está incompleto.'],
    [
      { number: '4242 4242 4242 4241' },
      'number',
      'Revisa el número: no es válido.',
    ],
    [{ expiry: '' }, 'expiry', 'Ingresa la fecha de vencimiento.'],
    [{ expiry: '13/28' }, 'expiry', 'Usa el formato MM/AA.'],
    [{ expiry: '11/26' }, 'expiry', 'La tarjeta está vencida.'],
    [{ expiry: '01/50' }, 'expiry', 'Revisa el año de vencimiento.'],
    [{ cvc: '12' }, 'cvc', 'El CVC tiene 3 dígitos.'],
    [
      { holder: 'Ana' },
      'holder',
      'Escribe el nombre como aparece en la tarjeta.',
    ],
    [{ holder: 'A'.repeat(81) }, 'holder', 'El nombre es demasiado largo.'],
    [{ holder: 'Ana G0mez' }, 'holder', 'Usa solo letras y espacios.'],
    [{ installments: 0 }, 'installments', 'Elige entre 1 y 36 cuotas.'],
    [{ installments: 37 }, 'installments', 'Elige entre 1 y 36 cuotas.'],
  ])('%j → %s', (change, field, message) => {
    expect(es[validateCard({ ...valid, ...change }, NOW)[field]!]).toBe(
      message,
    );
  });

  it('accepts a card that expires this month', () => {
    expect(
      validateCard({ ...valid, expiry: '12/26' }, NOW).expiry,
    ).toBeUndefined();
  });
});
