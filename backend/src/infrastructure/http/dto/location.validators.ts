import { ValidateBy, type ValidationOptions } from 'class-validator';
import { isCityOf, isDepartment } from '../../../domain/locations';

/** El departamento debe existir en la DIVIPOLA, escrito igual (ver GET /locations). */
export const IsColombianDepartment = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isColombianDepartment',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && isDepartment(value),
      },
    },
    options,
  );

/** La ciudad debe ser un municipio del departamento enviado en `departmentField`. */
export const IsCityOfDepartment = (
  departmentField: string,
  options?: ValidationOptions,
) =>
  ValidateBy(
    {
      name: 'isCityOfDepartment',
      constraints: [departmentField],
      validator: {
        validate: (value: unknown, args) => {
          const department = (args?.object as Record<string, unknown>)[
            departmentField
          ];
          return (
            typeof value === 'string' &&
            typeof department === 'string' &&
            isCityOf(value, department)
          );
        },
      },
    },
    options,
  );
