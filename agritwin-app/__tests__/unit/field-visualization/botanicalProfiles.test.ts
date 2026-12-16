import {
  botanicalProfile,
  plantProfiles,
} from '@/field-visualization/botanicalProfiles';

test('resolves distinct botanical profiles from scientific and common names', () => {
  expect(
    botanicalProfile({ name: 'Aceituna', scientific_name: 'Olea europaea' })
      ?.form,
  ).toBe('tree');
  expect(
    botanicalProfile({ name: 'Cebolla', scientific_name: 'Allium cepa' })?.form,
  ).toBe('bulb');
  expect(
    botanicalProfile({ name: 'Garbanzo', scientific_name: 'Cicer arietinum' })
      ?.form,
  ).toBe('legume');
  expect(botanicalProfile({ name: 'Lavanda', scientific_name: '' })?.form).toBe(
    'flower',
  );
});

test('keeps unique scientific names and leaves unknown crops unresolved', () => {
  expect(new Set(plantProfiles.map((p) => p.id)).size).toBe(
    plantProfiles.length,
  );
  expect(
    botanicalProfile({ name: 'Unknown crop', scientific_name: '' }),
  ).toBeUndefined();
});
