import { COLOMBIA } from './colombia-locations';
import { departments, isCityOf, isDepartment } from './locations';

describe('locations (DIVIPOLA)', () => {
  it('has the 33 departments and 1122 municipalities', () => {
    expect(departments()).toBe(COLOMBIA);
    expect(COLOMBIA).toHaveLength(33);
    expect(COLOMBIA.reduce((n, d) => n + d.cities.length, 0)).toBe(1122);
  });

  it('knows departments by their exact name', () => {
    expect(isDepartment('Antioquia')).toBe(true);
    expect(isDepartment('Bogotá, D.C.')).toBe(true);
    expect(isDepartment('antioquia')).toBe(false);
    expect(isDepartment('Cundinamrca')).toBe(false);
  });

  it('only accepts a city that belongs to the department', () => {
    expect(isCityOf('Medellín', 'Antioquia')).toBe(true);
    expect(isCityOf('Bogotá, D.C.', 'Bogotá, D.C.')).toBe(true);
    expect(isCityOf('Bogotá, D.C.', 'Cundinamarca')).toBe(false);
    expect(isCityOf('Medellin', 'Antioquia')).toBe(false);
    expect(isCityOf('Medellín', 'Narnia')).toBe(false);
  });

  it('keeps cities sorted and unique within each department', () => {
    for (const department of COLOMBIA) {
      const names = department.cities.map((c) => c.name);
      expect(new Set(names).size).toBe(names.length);
      expect([...names].sort(new Intl.Collator('es-CO').compare)).toEqual(
        names,
      );
    }
  });
});
