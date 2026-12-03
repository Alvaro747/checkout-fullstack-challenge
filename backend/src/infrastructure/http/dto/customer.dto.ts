import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import { DigitsOnly, NormalizeEmail, Trim } from './transforms';

/** Letras (con tildes y ñ), espacios, apóstrofes, puntos y guiones: "María José O'Neil". */
const PERSON_NAME = /^[A-Za-zÀ-ÖØ-öø-ÿ' .-]+$/;
/** Celular colombiano: 10 dígitos que empiezan por 3. */
const CO_MOBILE = /^3\d{9}$/;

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
