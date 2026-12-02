import { ApiProperty } from '@nestjs/swagger';

export class CityResponse {
  @ApiProperty({ example: '05001', description: 'Código DANE del municipio.' })
  code!: string;

  @ApiProperty({ example: 'Medellín' })
  name!: string;
}

export class DepartmentResponse {
  @ApiProperty({ example: '05', description: 'Código DANE del departamento.' })
  code!: string;

  @ApiProperty({ example: 'Antioquia' })
  name!: string;

  @ApiProperty({ type: CityResponse, isArray: true })
  cities!: CityResponse[];
}
