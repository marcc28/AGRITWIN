import type { EditablePlanting } from '../components/FieldPlantingEditor';

export function validatePlantingRecords(
  records: EditablePlanting[],
  sections: string[],
): string | null {
  if (records.some((record) => record.needsFao && !record.fao_id)) {
    return 'settings.fieldPlanting.pickFromList';
  }
  const current = new Set<string>();
  for (const record of records) {
    if (record.period !== 'current') continue;
    let targets: string[];
    if (record.section) targets = [record.section];
    else if (sections.length) targets = sections;
    else targets = [''];
    if (targets.some((target) => current.has(target))) {
      return 'settings.fieldPlanting.zoneAlreadyHasCrop';
    }
    targets.forEach((target) => current.add(target));
  }
  return null;
}
