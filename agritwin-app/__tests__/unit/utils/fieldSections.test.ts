import { nextFieldSectionName } from '../../../src/utils/fieldSections';

it('reuses an available zone number without duplicating an existing name', () => {
  expect(
    nextFieldSectionName(
      [{ name: 'Zona 1' }, { name: 'Zona 3' }],
      (number) => `Zona ${number}`,
    ),
  ).toBe('Zona 2');
});
