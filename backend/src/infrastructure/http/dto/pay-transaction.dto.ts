import { ApiProperty } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_INSTALLMENTS = 36;

/**
 * Cuerpo de POST /transactions/:id/payment. La tarjeta NUNCA llega aquí:
 * el navegador la tokeniza con la llave pública de la pasarela y solo envía el token.
 */
export class PayTransactionDto {
  @ApiProperty({
    example: 'tok_stagtest_5113_2D844f4Ee17c3de3213eAa87E2E0Bb66',
    description: 'Token de la tarjeta que devolvió la pasarela al tokenizarla.',
  })
  @IsString({ message: 'cardToken debe ser texto' })
  @MaxLength(200, { message: 'cardToken es demasiado largo' })
  @Matches(/^tok_[A-Za-z0-9_]+$/, {
    message: 'cardToken debe ser un token de tarjeta (tok_...)',
  })
  cardToken!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: MAX_INSTALLMENTS,
    example: 1,
    description: 'Número de cuotas.',
  })
  @IsInt({ message: 'installments debe ser un número entero' })
  @Min(1, { message: 'installments debe ser mayor o igual a 1' })
  @Max(MAX_INSTALLMENTS, {
    message: `installments debe ser menor o igual a ${MAX_INSTALLMENTS}`,
  })
  installments!: number;

  @ApiProperty({
    description:
      'Token de aceptación del reglamento (lo entrega GET /checkout/config). Prueba que el cliente lo aceptó.',
  })
  @IsString({ message: 'acceptanceToken debe ser texto' })
  @IsNotEmpty({ message: 'acceptanceToken es obligatorio' })
  @MaxLength(4000, { message: 'acceptanceToken es demasiado largo' })
  acceptanceToken!: string;

  @ApiProperty({
    description:
      'Token de autorización de tratamiento de datos personales (lo entrega GET /checkout/config).',
  })
  @IsString({ message: 'personalAuthToken debe ser texto' })
  @IsNotEmpty({ message: 'personalAuthToken es obligatorio' })
  @MaxLength(4000, { message: 'personalAuthToken es demasiado largo' })
  personalAuthToken!: string;
}
