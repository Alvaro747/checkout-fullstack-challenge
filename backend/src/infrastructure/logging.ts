import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Level } from 'pino';

/**
 * Configuración de logs (pino). En producción: JSON de una línea, consultable por campo en
 * CloudWatch Logs Insights. En desarrollo: legible. En tests: silencioso.
 *
 * Cada petición tiene un requestId que aparece en todos sus logs, en la cabecera X-Request-Id
 * y en las respuestas de error: con él se encuentra todo lo que pasó en esa petición.
 */

export const REDACTED = '[REDACTED]';

/**
 * Campos que NUNCA deben quedar en un log: tokens de tarjeta y de aceptación, llaves, firmas,
 * credenciales y datos personales. Se redactan a cualquier profundidad hasta 4 niveles,
 * como defensa adicional: el código no debería intentar registrarlos.
 */
const SENSITIVE_KEYS = [
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'secret',
  'privateKey',
  'integrityKey',
  'signature',
  'token',
  'cardToken',
  'acceptanceToken',
  'personalAuthToken',
  'acceptance_token',
  'accept_personal_auth',
  'number',
  'cvc',
  'email',
  'customerEmail',
  'customer_email',
  'phoneNumber',
  'phone_number',
  'fullName',
  'recipientName',
  'addressLine',
];

export const REDACT_PATHS = SENSITIVE_KEYS.flatMap((key) => {
  const k = /^[A-Za-z_]\w*$/.test(key) ? key : `["${key}"]`;
  const sep = k.startsWith('[') ? '' : '.';
  return [k, `*${sep}${k}`, `*.*${sep}${k}`, `*.*.*${sep}${k}`];
});

/** Solo se acepta un id entrante con formato seguro (evita inyectar texto en los logs). */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._=-]{8,128}$/;

/**
 * Id de la petición: el X-Request-Id que envíe el cliente, o el X-Amz-Cf-Id que agrega CloudFront
 * (así se puede cruzar con los logs de CloudFront), o uno nuevo.
 */
export const requestIdFrom = (req: IncomingMessage): string => {
  for (const header of ['x-request-id', 'x-amz-cf-id']) {
    const value = req.headers[header];
    if (typeof value === 'string' && SAFE_REQUEST_ID.test(value)) {
      return value;
    }
  }
  return randomUUID();
};

const levelFor = (statusCode: number, error?: Error): Level => {
  if (error || statusCode >= 500) return 'error';
  if (statusCode >= 400) return 'warn';
  return 'info';
};

export const loggerParams = (env: NodeJS.ProcessEnv = process.env): Params => {
  const production = env.NODE_ENV === 'production';
  const test = env.NODE_ENV === 'test';

  return {
    pinoHttp: {
      level: env.LOG_LEVEL ?? (test ? 'silent' : 'info'),
      transport:
        production || test
          ? undefined
          : {
              target: 'pino-pretty',
              options: {
                singleLine: true,
                translateTime: 'SYS:HH:MM:ss',
                // En el formato legible, método, ruta y código ya están en el mensaje.
                ignore: 'pid,hostname,req,res',
              },
            },
      redact: { paths: REDACT_PATHS, censor: REDACTED },
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const id = requestIdFrom(req);
        res.setHeader('X-Request-Id', id);
        return id;
      },
      customAttributeKeys: { reqId: 'requestId', responseTime: 'durationMs' },
      // Solo el requestId en los logs de la aplicación; el detalle de la petición va en el log de acceso.
      quietReqLogger: true,
      // Del request y la respuesta solo se registran método, ruta y código: nunca cabeceras ni cuerpo.
      serializers: {
        req: (req: { id: unknown; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, error) => levelFor(res.statusCode, error),
      customSuccessMessage: (req, res) =>
        `${req.method} ${req.url} → ${res.statusCode}`,
      customErrorMessage: (req, res) =>
        `${req.method} ${req.url} → ${res.statusCode}`,
      // El health lo consultan Docker y el monitoreo cada pocos segundos: no aporta en los logs.
      autoLogging: {
        ignore: (req: IncomingMessage) =>
          req.url?.startsWith('/api/v1/health') ?? false,
      },
    },
  };
};
