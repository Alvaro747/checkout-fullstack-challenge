export interface AppConfig {
  port: number;
  databaseUrl: string;
  payment: {
    apiUrl: string;
    publicKey: string;
    privateKey: string;
    integrityKey: string;
  };
  fees: {
    baseFeeInCents: number;
    deliveryFeeInCents: number;
  };
}

type RawEnv = Record<string, unknown>;

/**
 * Valida las variables de entorno al arrancar. Si algo falta o es inválido,
 * la API no inicia y el error lista todas las variables con problema.
 */
export function validateEnv(env: RawEnv): AppConfig {
  const errors: string[] = [];

  const text = (name: string): string => {
    const value = env[name];
    if (typeof value !== 'string' || value.trim() === '') {
      errors.push(`${name} es obligatoria`);
      return '';
    }
    return value.trim();
  };

  const withPrefix = (name: string, prefixes: string[]): string => {
    const value = text(name);
    if (value && !prefixes.some((prefix) => value.startsWith(prefix))) {
      errors.push(`${name} debe empezar por ${prefixes.join(' o ')}`);
    }
    return value;
  };

  const httpsUrl = (name: string): string => {
    const value = text(name);
    if (value && !/^https:\/\/\S+$/.test(value)) {
      errors.push(`${name} debe ser una URL https`);
    }
    return value.replace(/\/+$/, '');
  };

  const nonNegativeInt = (name: string, fallback?: number): number => {
    const value = env[name];
    if ((value === undefined || value === '') && fallback !== undefined) {
      return fallback;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 0) {
      errors.push(`${name} debe ser un entero mayor o igual a 0`);
      return 0;
    }
    return parsed;
  };

  const config: AppConfig = {
    port: nonNegativeInt('PORT', 3000),
    databaseUrl: withPrefix('DATABASE_URL', ['postgresql://', 'postgres://']),
    payment: {
      apiUrl: httpsUrl('PAYMENT_API_URL'),
      publicKey: withPrefix('PAYMENT_PUBLIC_KEY', ['pub_']),
      privateKey: withPrefix('PAYMENT_PRIVATE_KEY', ['prv_']),
      integrityKey: text('PAYMENT_INTEGRITY_KEY'),
    },
    fees: {
      baseFeeInCents: nonNegativeInt('BASE_FEE_IN_CENTS'),
      deliveryFeeInCents: nonNegativeInt('DELIVERY_FEE_IN_CENTS'),
    },
  };

  if (errors.length > 0) {
    throw new Error(`Configuración inválida:\n- ${errors.join('\n- ')}`);
  }
  return config;
}
