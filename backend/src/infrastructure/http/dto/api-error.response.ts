import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Solo para documentar en Swagger la forma única de los errores. */
class ApiErrorDetail {
  @ApiProperty({ example: 'PRODUCT_NOT_FOUND' })
  code!: string;

  @ApiProperty({ example: 'El producto no existe o ya no está disponible.' })
  message!: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { fields: [{ field: 'id', message: 'id debe ser un UUID.' }] },
  })
  details?: Record<string, unknown>;
}

export class ApiErrorResponse {
  @ApiProperty({ type: ApiErrorDetail })
  error!: ApiErrorDetail;
}
