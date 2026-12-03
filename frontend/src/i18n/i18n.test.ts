import { errorMessage } from './errors';
import {
  detectLanguage,
  LANGUAGE_STORAGE_KEY,
  localeOf,
  saveLanguage,
  translate,
} from '.';
import { en, es } from './messages';

describe('translate', () => {
  it('replaces parameters and picks singular or plural', () => {
    expect(translate('es', 'stock.available', { count: 12 })).toBe(
      '12 disponibles',
    );
    expect(translate('es', 'card.installmentsCount', { count: 1 })).toBe(
      '1 cuota',
    );
    expect(translate('es', 'card.installmentsCount', { count: 3 })).toBe(
      '3 cuotas',
    );
    expect(translate('en', 'card.installmentsCount', { count: 1 })).toBe(
      '1 installment',
    );
    expect(translate('en', 'product.pay')).toBe('Pay with credit card');
  });

  it('leaves a placeholder untouched when the parameter is missing', () => {
    expect(translate('es', 'delivery.acceptTerms')).toBe('Acepto el {link}');
  });

  it('has every Spanish key translated to English', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const value of Object.values(en)) expect(value.trim()).not.toBe('');
  });

  it('knows the locale of each language', () => {
    expect(localeOf('es')).toBe('es-CO');
    expect(localeOf('en')).toBe('en-US');
  });
});

describe('detectLanguage', () => {
  beforeEach(() => localStorage.clear());

  it('uses the saved language first', () => {
    saveLanguage('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(detectLanguage(localStorage, ['es-CO'])).toBe('en');
  });

  it('falls back to the browser, Spanish unless the browser is in English', () => {
    expect(detectLanguage(localStorage, ['en-US', 'es'])).toBe('en');
    expect(detectLanguage(localStorage, ['es-CO'])).toBe('es');
    expect(detectLanguage(localStorage, ['fr-FR'])).toBe('es');
    expect(detectLanguage(localStorage, [])).toBe('es');
    expect(detectLanguage(undefined, undefined)).toMatch(/^(es|en)$/);
  });

  it('survives a blocked storage', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    expect(detectLanguage(blocked, ['en'])).toBe('en');
    expect(() => saveLanguage('es', blocked)).not.toThrow();
  });
});

describe('errorMessage', () => {
  const t = (key: keyof typeof es, params?: Record<string, string | number>) =>
    translate('es', key, params);

  it('explains out of stock with the units left, or that it sold out', () => {
    expect(
      errorMessage(t, {
        code: 'OUT_OF_STOCK',
        message: 'x',
        details: { available: 1 },
      }),
    ).toBe(
      'Solo quedan 1 unidad. Ajustamos la cantidad; no se hizo ningún cobro.',
    );
    expect(errorMessage(t, { code: 'OUT_OF_STOCK', message: 'x' })).toBe(
      'Se agotó este producto mientras comprabas. No se hizo ningún cobro.',
    );
  });

  it('adds the wait time when rate limited, and translates every code', () => {
    expect(
      errorMessage(t, {
        code: 'TOO_MANY_REQUESTS',
        message: 'x',
        retryAfterSeconds: 30,
      }),
    ).toBe('Demasiados intentos. Espera un momento. Intenta de nuevo en 30 s.');
    expect(errorMessage(t, { code: 'NETWORK_ERROR', message: 'x' })).toBe(
      'Sin conexión. Revisa tu internet e intenta de nuevo.',
    );
  });
});
