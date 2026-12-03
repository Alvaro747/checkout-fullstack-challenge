import { plainToInstance } from 'class-transformer';
import { ValidationError, validateSync } from 'class-validator';
import { EnvironmentVariables } from './environment-variables';

export interface AppConfig {
  port: number;
  trustProxyHops: number;
  /** Cada cuánto el servidor cierra los pagos pendientes; 0 lo desactiva (tests). */
  reconcileIntervalMs: number;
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

/** Si falta la variable, basta con decir que es obligatoria; si no, se listan sus reglas incumplidas. */
const describe = (error: ValidationError): string[] => {
  const messages = Object.entries(error.constraints ?? {});
  const missing = messages.find(([rule]) => rule === 'isNotEmpty');
  const unique = new Set(
    missing ? [missing[1]] : messages.map(([, message]) => message),
  );
  return [...unique];
};

/**
 * Valida las variables de entorno al arrancar (ConfigModule.forRoot({ validate })).
 * Si algo falta o es inválido, la API no inicia y el error lista todas las variables con problema.
 */
export function validateEnv(env: Record<string, unknown>): AppConfig {
  const vars = plainToInstance(EnvironmentVariables, env);
  const errors = validateSync(vars, { skipMissingProperties: false });

  if (errors.length > 0) {
    const lines = errors.flatMap(describe);
    throw new Error(`Configuración inválida:\n- ${lines.join('\n- ')}`);
  }

  return {
    port: vars.PORT ?? 3000,
    trustProxyHops: vars.TRUST_PROXY_HOPS ?? 0,
    reconcileIntervalMs: vars.PAYMENT_RECONCILE_INTERVAL_MS ?? 3000,
    databaseUrl: vars.DATABASE_URL,
    payment: {
      apiUrl: vars.PAYMENT_API_URL.replace(/\/+$/, ''),
      publicKey: vars.PAYMENT_PUBLIC_KEY,
      privateKey: vars.PAYMENT_PRIVATE_KEY,
      integrityKey: vars.PAYMENT_INTEGRITY_KEY,
    },
    fees: {
      baseFeeInCents: vars.BASE_FEE_IN_CENTS,
      deliveryFeeInCents: vars.DELIVERY_FEE_IN_CENTS,
    },
  };
}
