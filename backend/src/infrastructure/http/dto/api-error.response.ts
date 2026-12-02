import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ERROR_CODES } from '../error-catalog';

class FieldErrorDoc {
  @ApiProperty({ example: 'customer.email' })
  field!: string;

  @ApiProperty({ example: 'email debe ser un email válido' })
  message!: string;
}

class ErrorDetailsDoc {
  @ApiPropertyOptional({
    type: [FieldErrorDoc],
    description:
      'Solo en VALIDATION_ERROR: un elemento por cada regla incumplida.',
  })
  fields?: FieldErrorDoc[];
}

class ApiErrorDetail {
  @ApiProperty({
    enum: ERROR_CODES,
    enumName: 'ErrorCode',
    description:
      'Código estable para que el cliente decida qué mostrar. No cambia aunque cambie el mensaje.',
    example: 'PRODUCT_NOT_FOUND',
  })
  code!: string;

  @ApiProperty({
    description:
      'Mensaje en español, apto para mostrar al usuario como respaldo.',
    example: 'El producto no existe o ya no está disponible.',
  })
  message!: string;

  @ApiPropertyOptional({
    type: ErrorDetailsDoc,
    description: 'Datos adicionales; solo aparece cuando aportan algo.',
  })
  details?: ErrorDetailsDoc;

  @ApiProperty({
    example: '3b1f6a52-9c1e-4d7b-8b5e-2f0c4a9d1e77',
    description:
      'Id de la petición (también en la cabecera X-Request-Id). Con él se encuentran en los logs todos los detalles.',
  })
  requestId!: string;
}

/** Solo para documentar en Swagger la forma única de los errores. */
export class ApiErrorResponse {
  @ApiProperty({ type: ApiErrorDetail })
  error!: ApiErrorDetail;
}
