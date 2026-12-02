import { COLOMBIA } from './colombia-locations';

/** Departamentos y municipios de Colombia (DIVIPOLA del DANE). */
export interface City {
  code: string;
  name: string;
}

export interface Department {
  code: string;
  name: string;
  cities: City[];
}

const byName = new Map(
  COLOMBIA.map((department) => [
    department.name,
    new Set(department.cities.map((city) => city.name)),
  ]),
);

export const departments = (): readonly Department[] => COLOMBIA;

export const isDepartment = (name: string): boolean => byName.has(name);

/** La ciudad debe ser un municipio de ese departamento, con el nombre exacto de la DIVIPOLA. */
export const isCityOf = (city: string, department: string): boolean =>
  byName.get(department)?.has(city) ?? false;
