import type { Department } from '../types';

/** Búsqueda y nombres de departamentos y ciudades (DIVIPOLA). */

/** Para buscar sin importar tildes ni mayúsculas: «Bogota» encuentra «Bogotá, D.C.». */
export const searchKey = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Las que empiezan por lo escrito van primero; luego las que lo contienen. */
export function filterOptions(
  options: readonly string[],
  query: string,
): string[] {
  const key = searchKey(query);
  if (!key) return [...options];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const option of options) {
    const optionKey = searchKey(option);
    if (optionKey.startsWith(key)) starts.push(option);
    else if (optionKey.includes(key)) contains.push(option);
  }
  return [...starts, ...contains];
}

export const citiesOf = (
  departments: readonly Department[],
  region: string,
): string[] =>
  departments.find((d) => d.name === region)?.cities.map((c) => c.name) ?? [];

/** «Medellín, Antioquia»; en Bogotá la ciudad y el departamento se llaman igual. */
export const placeLabel = (city: string, region: string): string =>
  city === region ? city : `${city}, ${region}`;
