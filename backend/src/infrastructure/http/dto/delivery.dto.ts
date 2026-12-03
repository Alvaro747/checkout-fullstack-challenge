import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';
import {
  IsCityOfDepartment,
  IsColombianDepartment,
} from './location.validators';
import { DigitsOnly, EmptyToNull, Trim } from './transforms';

/** Código postal colombiano: 6 dígitos. */
const CO_POSTAL_CODE = /^\d{6}$/;

export class DeliveryDto {
  @ApiProperty({
    example: 'Cl. 10 #5-20, apto 301',
    minLength: 5,
    maxLength: 120,
  })
  @Trim()
  @IsString({ message: 'addressLine debe ser texto' })
  @Length(5, 120, {
    message: 'addressLine debe tener entre 5 y 120 caracteres',
  })
  addressLine!: string;

  @ApiProperty({
    example: 'Medellín',
    description:
      'Municipio del departamento, escrito exactamente como en GET /locations (DIVIPOLA del DANE).',
  })
  @Trim()
  @IsString({ message: 'city debe ser texto' })
  @IsCityOfDepartment('region', {
    message: 'city debe ser un municipio del departamento (ver GET /locations)',
  })
  city!: string;

  @ApiProperty({
    example: 'Antioquia',
    description:
      'Departamento, escrito exactamente como en GET /locations (DIVIPOLA del DANE).',
  })
  @Trim()
  @IsString({ message: 'region debe ser texto' })
  @IsColombianDepartment({
    message: 'region debe ser un departamento de Colombia (ver GET /locations)',
  })
  region!: string;

  @ApiPropertyOptional({
    example: '110111',
    nullable: true,
    description: 'Código postal de 6 dígitos (opcional).',
  })
  @EmptyToNull()
  @IsOptional()
  @DigitsOnly()
  @Matches(CO_POSTAL_CODE, { message: 'postalCode debe tener 6 dígitos' })
  postalCode?: string | null;
}
