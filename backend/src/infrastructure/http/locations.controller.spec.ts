import { LocationsController } from './locations.controller';

it('lists the departments with their municipalities', () => {
  const list = new LocationsController().list();
  expect(list).toHaveLength(33);
  expect(list.find((d) => d.name === 'Antioquia')?.cities).toContainEqual({
    code: '05001',
    name: 'Medellín',
  });
});
