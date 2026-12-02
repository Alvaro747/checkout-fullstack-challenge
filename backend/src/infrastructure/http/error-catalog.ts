import { HttpStatus } from '@nestjs/common';

/**
 * Catálogo de errores: única fuente de verdad de códigos, estados HTTP y mensajes.
 * Lo usan el mapeo de errores de negocio, el filtro global y la documentación de Swagger,
 * así lo que se documenta es exactamente lo que la API responde.
 */
const DEFINITIONS = {
  VALIDATION_ERROR: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Revisa los datos enviados.',
    when: 'Algún dato no cumple el formato esperado.',
    exampleDetails: {
      fields: [{ field: 'id', message: 'id debe ser un UUID v4.' }],
    },
  },
  PRODUCT_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'El producto no existe o ya no está disponible.',
    when: 'El id no corresponde a ningún producto.',
  },
  TRANSACTION_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'La transacción no existe.',
    when: 'El id no corresponde a ninguna transacción (p. ej. un id viejo guardado en el navegador).',
  },
  CUSTOMER_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'El cliente no existe.',
    when: 'El id no corresponde a ningún cliente.',
  },
  DELIVERY_NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'La entrega no existe.',
    when: 'El id no corresponde a ninguna entrega.',
  },
  OUT_OF_STOCK: {
    status: HttpStatus.CONFLICT,
    message: 'No hay unidades suficientes de este producto.',
    when: 'La cantidad pedida supera el stock actual. Se valida al crear la transacción y otra vez antes de cobrar.',
    exampleDetails: { available: 2, requested: 3 },
  },
  TRANSACTION_NOT_PENDING: {
    status: HttpStatus.CONFLICT,
    message: 'La transacción ya terminó y no se puede volver a pagar.',
    when: 'Se intenta pagar una transacción con estado final (APPROVED, DECLINED, VOIDED o ERROR).',
    exampleDetails: { status: 'APPROVED' },
  },
  PAYMENT_IN_PROGRESS: {
    status: HttpStatus.CONFLICT,
    message: 'El pago de esta transacción ya está en proceso.',
    when: 'El cobro ya se había iniciado (doble clic, otra pestaña o reintento tras recargar). Nunca se cobra dos veces.',
  },
  PAYMENT_DATA_REJECTED: {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    message: 'La pasarela rechazó los datos del pago. Revisa tu tarjeta.',
    when: 'La pasarela rechazó la solicitud antes de cobrar (token vencido o inválido). La transacción queda en ERROR, sin cargo.',
    exampleDetails: {
      gatewayMessages: ['payment_method.token: Formato inválido'],
    },
  },
  PAYMENT_GATEWAY_UNAVAILABLE: {
    status: HttpStatus.BAD_GATEWAY,
    message: 'No pudimos conectar con el sistema de pagos. Inténtalo de nuevo.',
    when: 'La pasarela no responde al pedir la configuración del checkout.',
  },
  NOT_FOUND: {
    status: HttpStatus.NOT_FOUND,
    message: 'El recurso solicitado no existe.',
    when: 'La ruta no existe.',
  },
  PAYLOAD_TOO_LARGE: {
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    message: 'La solicitud es demasiado grande.',
    when: 'El cuerpo supera el tamaño máximo permitido.',
  },
  TOO_MANY_REQUESTS: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: 'Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.',
    when: 'Se superó el límite de 120 solicitudes por minuto. La cabecera Retry-After indica cuántos segundos esperar.',
  },
  INTERNAL_ERROR: {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Algo salió mal. Inténtalo de nuevo.',
    when: 'Error inesperado. El detalle técnico solo queda en el log del servidor.',
  },
  DATABASE_UNAVAILABLE: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    message: 'La base de datos no responde.',
    when: 'La API no puede conectarse a PostgreSQL.',
  },
} satisfies Record<string, CatalogEntry>;

interface CatalogEntry {
  status: HttpStatus;
  message: string;
  when: string;
  exampleDetails?: Record<string, unknown>;
}

export type ErrorCode = keyof typeof DEFINITIONS;

export const ERROR_CATALOG: Record<ErrorCode, CatalogEntry> = DEFINITIONS;

export const ERROR_CODES = Object.keys(ERROR_CATALOG) as ErrorCode[];
