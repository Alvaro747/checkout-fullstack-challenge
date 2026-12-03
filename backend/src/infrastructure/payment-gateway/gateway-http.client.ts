import type { Logger } from '@nestjs/common';
import { ResultAsync } from 'neverthrow';
import { DomainError, paymentGatewayUnavailable } from '../../domain/errors';
import type { AppConfig } from '../config';

export interface HttpReply {
  status: number;
  body: unknown;
}

export interface GatewayRequest {
  auth?: 'private';
  body?: unknown;
  timeoutMs: number;
}

/**
 * Cliente HTTP de la pasarela: llaves, timeout, JSON tolerante (un 504 de CloudFront llega en HTML)
 * y logs de cada llamada. Una red caída o un timeout se convierten en PAYMENT_GATEWAY_UNAVAILABLE.
 */
export class GatewayHttpClient {
  constructor(
    private readonly settings: AppConfig['payment'],
    private readonly logger: Logger,
    private readonly now: () => number,
  ) {}

  request(
    operation: string,
    method: 'GET' | 'POST',
    path: string,
    options: GatewayRequest,
  ): ResultAsync<HttpReply, DomainError> {
    const startedAt = this.now();
    return ResultAsync.fromPromise(
      this.send(method, path, options).then((reply) => {
        // Solo operación, método, código y latencia: nunca la URL completa, el cuerpo ni las cabeceras.
        this.logger.log({
          msg: `Pasarela ${operation} → HTTP ${reply.status}`,
          event: 'gateway.response',
          operation,
          method,
          status: reply.status,
          durationMs: this.now() - startedAt,
        });
        return reply;
      }),
      (cause) => {
        this.logger.warn({
          msg: `Pasarela sin respuesta en ${operation}`,
          event: 'gateway.unreachable',
          operation,
          method,
          reason: cause instanceof Error ? cause.name : 'unknown',
          durationMs: this.now() - startedAt,
        });
        return paymentGatewayUnavailable();
      },
    );
  }

  private async send(
    method: 'GET' | 'POST',
    path: string,
    options: GatewayRequest,
  ): Promise<HttpReply> {
    const response = await fetch(`${this.settings.apiUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(options.auth === 'private'
          ? { Authorization: `Bearer ${this.settings.privateKey}` }
          : {}),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs),
    });
    return { status: response.status, body: parseJson(await response.text()) };
  }
}

/** JSON o null: p. ej. la página HTML de un 504 de CloudFront. */
function parseJson(text: string): unknown {
  try {
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    return null;
  }
}
