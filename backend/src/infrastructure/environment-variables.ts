import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
} from 'class-validator';

/** Convierte a número; un valor vacío queda como undefined para que se reporte como obligatorio. */
const ToNumber = () =>
  Transform(({ value }: { value: unknown }) =>
    value === undefined || value === '' ? undefined : Number(value),
  );

const required = (name: string) => ({ message: `${name} es obligatoria` });

/** Variables de entorno y sus reglas: la API no arranca si alguna no las cumple. */
export class EnvironmentVariables {
  @IsOptional()
  @ToNumber()
  @IsInt({ message: 'PORT debe ser un entero' })
  @Min(1, { message: 'PORT debe estar entre 1 y 65535' })
  @Max(65535, { message: 'PORT debe estar entre 1 y 65535' })
  PORT: number = 3000;

  /** Cantidad de proxies delante de la API (1 detrás de CloudFront). 0 en local. */
  @IsOptional()
  @ToNumber()
  @IsInt({ message: 'TRUST_PROXY_HOPS debe ser un entero' })
  @Min(0, { message: 'TRUST_PROXY_HOPS debe ser mayor o igual a 0' })
  @Max(5, { message: 'TRUST_PROXY_HOPS debe ser menor o igual a 5' })
  TRUST_PROXY_HOPS: number = 0;

  /** Cada cuánto se cierran en el servidor los pagos pendientes. 0 lo desactiva. */
  @IsOptional()
  @ToNumber()
  @IsInt({ message: 'PAYMENT_RECONCILE_INTERVAL_MS debe ser un entero' })
  @Min(0, {
    message: 'PAYMENT_RECONCILE_INTERVAL_MS debe ser mayor o igual a 0',
  })
  @Max(60_000, {
    message: 'PAYMENT_RECONCILE_INTERVAL_MS debe ser menor o igual a 60000',
  })
  PAYMENT_RECONCILE_INTERVAL_MS: number = 3000;

  @IsNotEmpty(required('DATABASE_URL'))
  @Matches(/^postgres(ql)?:\/\//, {
    message: 'DATABASE_URL debe empezar por postgresql:// o postgres://',
  })
  DATABASE_URL!: string;

  @IsNotEmpty(required('PAYMENT_API_URL'))
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'PAYMENT_API_URL debe ser una URL https' },
  )
  PAYMENT_API_URL!: string;

  @IsNotEmpty(required('PAYMENT_PUBLIC_KEY'))
  @Matches(/^pub_/, { message: 'PAYMENT_PUBLIC_KEY debe empezar por pub_' })
  PAYMENT_PUBLIC_KEY!: string;

  @IsNotEmpty(required('PAYMENT_PRIVATE_KEY'))
  @Matches(/^prv_/, { message: 'PAYMENT_PRIVATE_KEY debe empezar por prv_' })
  PAYMENT_PRIVATE_KEY!: string;

  @IsNotEmpty(required('PAYMENT_INTEGRITY_KEY'))
  @IsString()
  PAYMENT_INTEGRITY_KEY!: string;

  @IsNotEmpty(required('BASE_FEE_IN_CENTS'))
  @ToNumber()
  @IsInt({ message: 'BASE_FEE_IN_CENTS debe ser un entero mayor o igual a 0' })
  @Min(0, { message: 'BASE_FEE_IN_CENTS debe ser un entero mayor o igual a 0' })
  BASE_FEE_IN_CENTS!: number;

  @IsNotEmpty(required('DELIVERY_FEE_IN_CENTS'))
  @ToNumber()
  @IsInt({
    message: 'DELIVERY_FEE_IN_CENTS debe ser un entero mayor o igual a 0',
  })
  @Min(0, {
    message: 'DELIVERY_FEE_IN_CENTS debe ser un entero mayor o igual a 0',
  })
  DELIVERY_FEE_IN_CENTS!: number;
}
