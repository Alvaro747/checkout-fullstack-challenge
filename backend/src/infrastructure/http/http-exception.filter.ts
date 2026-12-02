import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ErrorCode } from './error-catalog';
import { ApiErrorBody, apiErrorBody, isApiErrorBody } from './errors';

/** Errores que Nest/Express generan solos (ruta inexistente, JSON mal formado...) y su código en el catálogo. */
const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
};

/** Errores de Express/body-parser (JSON mal formado, body muy grande) traen status pero no son HttpException. */
const clientErrorStatus = (exception: unknown): number | undefined => {
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500
    ? status
    : undefined;
};

/**
 * Filtro global: garantiza que TODA respuesta de error tenga la forma
 * { error: { code, message, details? } }. Los errores inesperados se registran
 * en el log y al cliente solo le llega un mensaje genérico (OWASP: sin detalles internos).
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const { id } = http.getRequest<{ id?: unknown }>();
    const { status, body } = this.toErrorResponse(exception);
    const requestId = typeof id === 'string' ? id : undefined;
    response
      .status(status)
      .json(requestId ? { error: { ...body.error, requestId } } : body);
  }

  private toErrorResponse(exception: unknown): {
    status: number;
    body: ApiErrorBody;
  } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      return {
        status,
        body: isApiErrorBody(body) ? body : this.fromStatus(status),
      };
    }

    const status = clientErrorStatus(exception);
    if (status) {
      return { status, body: this.fromStatus(status) };
    }

    this.logger.error(
      'Error inesperado',
      exception instanceof Error ? exception.stack : String(exception),
    );
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: apiErrorBody('INTERNAL_ERROR'),
    };
  }

  private fromStatus(status: HttpStatus): ApiErrorBody {
    const code = CODE_BY_STATUS[status];
    if (code) {
      return apiErrorBody(code);
    }
    return {
      error: {
        code: HttpStatus[status] ?? 'HTTP_ERROR',
        message: 'No se pudo procesar la solicitud.',
      },
    };
  }
}
