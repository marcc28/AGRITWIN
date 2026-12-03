import { useTranslation } from 'react-i18next';
import { FieldBoundaryPicker } from './FieldBoundaryPicker';
import type { MapPoint } from './field-location/types';
import type { AreaUnit } from '../utils/fieldGeometry';
import { nextFieldSectionName } from '../utils/fieldSections';

export type FieldSection = { name: string; points: MapPoint[] };

type Props = {
  point: MapPoint | null;
  sectionIndex: number | null;
  sections: FieldSection[];
  boundary: MapPoint[];
  excludedZones: MapPoint[][];
  unit: AreaUnit;
  onChange: (sections: FieldSection[]) => void;
  onCancel: () => void;
};

export function FieldSectionPicker({
  point,
  sectionIndex,
  sections,
  boundary,
  excludedZones,
  unit,
  onChange,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <FieldBoundaryPicker
      initialPoint={point}
      initialBoundary={
        sectionIndex === null ? [] : sections[sectionIndex].points
      }
      initialExcludedZones={[]}
      sections={sections
        .filter((_, index) => index !== sectionIndex)
        .map((section) => section.points)}
      contextBoundary={boundary}
      contextExcludedZones={excludedZones}
      sectionMode
      unit={unit}
      onCancel={onCancel}
      onConfirm={(points) => {
        onChange(
          sectionIndex === null
            ? [
                ...sections,
                {
                  name: nextFieldSectionName(sections, (number) =>
                    t('settings.fieldExtras.zoneName', { number }),
                  ),
                  points,
                },
              ]
            : sections.map((section, index) =>
                index === sectionIndex ? { ...section, points } : section,
              ),
        );
        onCancel();
      }}
    />
  );
}
