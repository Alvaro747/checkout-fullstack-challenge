import type {
  AppError,
  CheckoutConfig,
  CreateTransactionBody,
  Department,
  ErrorCode,
  PayTransactionBody,
  Product,
  Stock,
  Transaction,
} from '../types';

/** Misma ruta en desarrollo (proxy de Vite) y en producción (CloudFront): nunca hay CORS. */
export const API_BASE = '/api/v1';

/** Mensajes para el usuario según el code (el message de la API es solo respaldo). */
export const FRIENDLY_MESSAGES: Partial<Record<ErrorCode, string>> = {
  NETWORK_ERROR: 'Sin conexión. Revisa tu internet e intenta de nuevo.',
  PAYMENT_GATEWAY_UNAVAILABLE: 'No pudimos conectar con el sistema de pagos.',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Espera un momento.',
  INTERNAL_ERROR: 'Algo salió mal. Intenta de nuevo.',
  PRODUCT_NOT_FOUND: 'Este producto ya no está disponible.',
  PAYMENT_DATA_REJECTED: 'Revisa los datos de tu tarjeta.',
};

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly status = 0,
    readonly details?: Record<string, unknown>,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  toAppError(): AppError {
    return {
      code: this.code,
      message: FRIENDLY_MESSAGES[this.code] ?? this.message,
      ...(this.details ? { details: this.details } : {}),
      ...(this.retryAfterSeconds
        ? { retryAfterSeconds: this.retryAfterSeconds }
        : {}),
    };
  }
}

/** Convierte cualquier error en uno serializable para Redux. */
export const toAppError = (error: unknown): AppError =>
  error instanceof ApiError
    ? error.toAppError()
    : { code: 'INTERNAL_ERROR', message: FRIENDLY_MESSAGES.INTERNAL_ERROR! };

interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', FRIENDLY_MESSAGES.NETWORK_ERROR!);
  }

  const body = (await response.json().catch(() => null)) as
    T | ErrorBody | null;
  if (response.ok && body !== null) return body as T;

  const error = (body as ErrorBody | null)?.error;
  const retryAfter = Number(response.headers.get('Retry-After'));
  throw new ApiError(
    (error?.code as ErrorCode | undefined) ?? 'INTERNAL_ERROR',
    error?.message ?? FRIENDLY_MESSAGES.INTERNAL_ERROR!,
    response.status,
    error?.details,
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
  );
}

const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: 'POST', body: JSON.stringify(body) });

export const api = {
  getProducts: () => request<Product[]>('/products'),
  getProduct: (id: string) =>
    request<Product>(`/products/${encodeURIComponent(id)}`),
  getStock: (id: string) =>
    request<Stock>(`/products/${encodeURIComponent(id)}/stock`),
  getCheckoutConfig: () => request<CheckoutConfig>('/checkout/config'),
  getLocations: () => request<Department[]>('/locations'),
  createTransaction: (body: CreateTransactionBody) =>
    post<Transaction>('/transactions', body),
  payTransaction: (id: string, body: PayTransactionBody) =>
    post<Transaction>(`/transactions/${encodeURIComponent(id)}/payment`, body),
  getTransaction: (id: string) =>
    request<Transaction>(`/transactions/${encodeURIComponent(id)}`),
};
