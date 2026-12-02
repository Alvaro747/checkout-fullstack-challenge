import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  IsCityOfDepartment,
  IsColombianDepartment,
} from './location.validators';
import { DigitsOnly, EmptyToNull, NormalizeEmail, Trim } from './transforms';

/** Letras (con tildes y ñ), espacios, apóstrofes, puntos y guiones: "María José O'Neil". */
const PERSON_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ' .-]+$/;
/** Celular colombiano: 10 dígitos que empiezan por 3. */
const CO_MOBILE = /^3\d{9}$/;
/** Código postal colombiano: 6 dígitos. */
const CO_POSTAL_CODE = /^\d{6}$/;

export const MAX_QUANTITY = 10;

export class CustomerDto {
  @ApiProperty({
    example: 'ana@correo.co',
    maxLength: 254,
    description: 'Se guarda en minúsculas. Identifica al cliente.',
  })
  @NormalizeEmail()
  @IsEmail({}, { message: 'email debe ser un email válido' })
  @MaxLength(254, { message: 'email debe tener máximo 254 caracteres' })
  email!: string;

  @ApiProperty({ example: 'Ana Gómez', minLength: 3, maxLength: 80 })
  @Trim()
  @IsString({ message: 'fullName debe ser texto' })
  @Length(3, 80, { message: 'fullName debe tener entre 3 y 80 caracteres' })
  @Matches(PERSON_NAME, {
    message: 'fullName solo puede tener letras, espacios, puntos y guiones',
  })
  fullName!: string;

  @ApiProperty({
    example: '3001234567',
    description:
      'Celular colombiano de 10 dígitos que empieza por 3. Se aceptan espacios y guiones.',
  })
  @DigitsOnly()
  @Matches(CO_MOBILE, {
    message: 'phoneNumber debe ser un celular de 10 dígitos que empiece por 3',
  })
  phoneNumber!: string;
}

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

/** Cuerpo de POST /transactions. No lleva precios ni montos: los calcula el servidor. */
export class CreateTransactionDto {
  @ApiProperty({
    format: 'uuid',
    example: '3f1c2a9e-8d4b-4c1e-9a7f-2b6d5e4c3a21',
  })
  @IsUUID('4', { message: 'productId debe ser un UUID v4' })
  productId!: string;

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: MAX_QUANTITY,
    example: 1,
  })
  @IsInt({ message: 'quantity debe ser un número entero' })
  @Min(1, { message: 'quantity debe ser mayor o igual a 1' })
  @Max(MAX_QUANTITY, {
    message: `quantity debe ser menor o igual a ${MAX_QUANTITY}`,
  })
  quantity!: number;

  @ApiProperty({ type: CustomerDto })
  @IsObject({ message: 'customer es obligatorio' })
  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;

  @ApiProperty({ type: DeliveryDto })
  @IsObject({ message: 'delivery es obligatorio' })
  @ValidateNested()
  @Type(() => DeliveryDto)
  delivery!: DeliveryDto;
}
