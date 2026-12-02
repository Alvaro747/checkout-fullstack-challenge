import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { departments } from '../../domain/locations';
import { DepartmentResponse } from './dto/location.response';

@ApiTags('Ubicaciones')
@Controller('locations')
export class LocationsController {
  @Get()
  // Cambia solo si el DANE actualiza la DIVIPOLA: el navegador puede guardarla un día.
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({
    summary: 'Departamentos y municipios de Colombia',
    description:
      'La DIVIPOLA del DANE: 33 departamentos y 1.122 municipios, ordenados alfabéticamente. ' +
      'POST /transactions solo acepta un `delivery.region` y un `delivery.city` de esta lista, ' +
      'escritos igual y con la ciudad dentro de su departamento.',
  })
  @ApiOkResponse({ type: DepartmentResponse, isArray: true })
  list(): readonly DepartmentResponse[] {
    return departments();
  }
}
