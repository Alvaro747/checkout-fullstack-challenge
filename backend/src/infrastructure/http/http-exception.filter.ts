import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiErrorBody, isApiErrorBody } from './errors';

const MESSAGES: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Revisa los datos enviados.',
  [HttpStatus.NOT_FOUND]: 'El recurso solicitado no existe.',
  [HttpStatus.TOO_MANY_REQUESTS]:
    'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'La solicitud es demasiado grande.',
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
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toErrorResponse(exception);
    response.status(status).json(body);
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
      body: {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Algo salió mal. Inténtalo de nuevo.',
        },
      },
    };
  }

  private fromStatus(status: HttpStatus): ApiErrorBody {
    const code =
      status === HttpStatus.BAD_REQUEST
        ? 'VALIDATION_ERROR'
        : (HttpStatus[status] ?? 'HTTP_ERROR');
    return {
      error: {
        code,
        message: MESSAGES[status] ?? 'No se pudo procesar la solicitud.',
      },
    };
  }
}
