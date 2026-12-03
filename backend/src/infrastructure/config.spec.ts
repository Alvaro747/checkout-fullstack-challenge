import { validateEnv } from './config';

const validEnv = {
  PORT: '4000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  PAYMENT_API_URL: 'https://sandbox.example.com/v1/',
  PAYMENT_PUBLIC_KEY: 'pub_test_123',
  PAYMENT_PRIVATE_KEY: 'prv_test_123',
  PAYMENT_INTEGRITY_KEY: 'test_integrity_123',
  BASE_FEE_IN_CENTS: '300000',
  DELIVERY_FEE_IN_CENTS: '1000000',
};

describe('validateEnv', () => {
  it('returns a typed config when every variable is valid', () => {
    expect(validateEnv(validEnv)).toEqual({
      port: 4000,
      trustProxyHops: 0,
      reconcileIntervalMs: 3000,
      databaseUrl: 'postgresql://user:pass@localhost:5432/db',
      payment: {
        apiUrl: 'https://sandbox.example.com/v1',
        publicKey: 'pub_test_123',
        privateKey: 'prv_test_123',
        integrityKey: 'test_integrity_123',
      },
      fees: { baseFeeInCents: 300000, deliveryFeeInCents: 1000000 },
    });
  });

  it('defaults PORT to 3000 when it is not set', () => {
    const env: Record<string, string> = { ...validEnv };
    delete env.PORT;
    expect(validateEnv(env).port).toBe(3000);
  });

  it('defaults PORT to 3000 when it is empty', () => {
    expect(validateEnv({ ...validEnv, PORT: '' }).port).toBe(3000);
  });

  it('reads TRUST_PROXY_HOPS and rejects invalid values', () => {
    expect(
      validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '1' }).trustProxyHops,
    ).toBe(1);
    expect(() => validateEnv({ ...validEnv, TRUST_PROXY_HOPS: '-1' })).toThrow(
      'TRUST_PROXY_HOPS debe ser mayor o igual a 0',
    );
  });

  it('reads PAYMENT_RECONCILE_INTERVAL_MS (0 disables it) and rejects invalid values', () => {
    expect(
      validateEnv({ ...validEnv, PAYMENT_RECONCILE_INTERVAL_MS: '0' })
        .reconcileIntervalMs,
    ).toBe(0);
    expect(() =>
      validateEnv({ ...validEnv, PAYMENT_RECONCILE_INTERVAL_MS: '120000' }),
    ).toThrow('PAYMENT_RECONCILE_INTERVAL_MS debe ser menor o igual a 60000');
  });

  it('rejects an out-of-range PORT', () => {
    expect(() => validateEnv({ ...validEnv, PORT: '70000' })).toThrow(
      'PORT debe estar entre 1 y 65535',
    );
  });

  it('treats an empty fee as missing instead of zero', () => {
    expect(() => validateEnv({ ...validEnv, BASE_FEE_IN_CENTS: '' })).toThrow(
      'BASE_FEE_IN_CENTS es obligatoria',
    );
  });

  it('reports only "es obligatoria" for a missing variable', () => {
    const { PAYMENT_PUBLIC_KEY: _missing, ...env } = validEnv;
    void _missing;
    let message = '';
    try {
      validateEnv(env);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('PAYMENT_PUBLIC_KEY es obligatoria');
    expect(message).not.toContain('PAYMENT_PUBLIC_KEY debe empezar por pub_');
  });

  it('lists every missing variable in a single error', () => {
    expect(() => validateEnv({})).toThrow(
      /DATABASE_URL es obligatoria[\s\S]*PAYMENT_API_URL es obligatoria[\s\S]*PAYMENT_INTEGRITY_KEY es obligatoria/,
    );
  });

  it('rejects keys with the wrong prefix', () => {
    expect(() =>
      validateEnv({ ...validEnv, PAYMENT_PRIVATE_KEY: 'pub_wrong' }),
    ).toThrow('PAYMENT_PRIVATE_KEY debe empezar por prv_');
  });

  it('rejects a non-https payment URL', () => {
    expect(() =>
      validateEnv({ ...validEnv, PAYMENT_API_URL: 'http://insecure.com' }),
    ).toThrow('PAYMENT_API_URL debe ser una URL https');
  });

  it('rejects negative or non-integer fees', () => {
    expect(() => validateEnv({ ...validEnv, BASE_FEE_IN_CENTS: '-1' })).toThrow(
      'BASE_FEE_IN_CENTS debe ser un entero mayor o igual a 0',
    );
    expect(() =>
      validateEnv({ ...validEnv, DELIVERY_FEE_IN_CENTS: '10.5' }),
    ).toThrow('DELIVERY_FEE_IN_CENTS debe ser un entero mayor o igual a 0');
  });

  it('rejects a database URL that is not PostgreSQL', () => {
    expect(() =>
      validateEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' }),
    ).toThrow('DATABASE_URL debe empezar por postgresql:// o postgres://');
  });
});
