import { departments } from '../test/fixtures';
import { citiesOf, placeLabel, searchKey } from './places';

describe('places', () => {
  it('lists the cities of a department', () => {
    expect(citiesOf(departments, 'Antioquia')).toEqual([
      'Medellín',
      'Envigado',
    ]);
    expect(citiesOf(departments, 'Narnia')).toEqual([]);
  });

  it('searches without accents or case', () => {
    expect(searchKey('  Bogotá, D.C. ')).toBe('bogota, d.c.');
    expect(searchKey('MEDELLÍN')).toBe(searchKey('medellin'));
  });

  it('does not repeat Bogotá in the label', () => {
    expect(placeLabel('Medellín', 'Antioquia')).toBe('Medellín, Antioquia');
    expect(placeLabel('Bogotá, D.C.', 'Bogotá, D.C.')).toBe('Bogotá, D.C.');
  });
});
