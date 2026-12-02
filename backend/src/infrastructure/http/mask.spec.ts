import { maskEmail, maskPhone } from './mask';

describe('maskEmail', () => {
  it.each([
    ['ana@correo.co', 'a**@correo.co'],
    ['ana.gomez@correo.co', 'a********@correo.co'],
    ['a@correo.co', 'a*@correo.co'],
    ['sin-arroba', '***'],
    ['@correo.co', '***'],
  ])('%s -> %s', (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });
});

describe('maskPhone', () => {
  it.each([
    ['3001234567', '******4567'],
    ['1234', '****'],
    ['12', '**'],
  ])('%s -> %s', (phone, masked) => {
    expect(maskPhone(phone)).toBe(masked);
  });
});
