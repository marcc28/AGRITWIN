export type PlantingDraft = {
  id: number;
  crop: string;
  fao_id?: string | null;
  period: 'current' | 'last-year';
  sections: string[] | null;
};

export type PlantingRecord = {
  crop: string;
  fao_id?: string | null;
  period: 'current' | 'last-year';
  section: string | null;
};

export function plantingHistoryFromDrafts(
  drafts: PlantingDraft[],
  sectionNames: string[],
): PlantingRecord[] {
  return drafts.flatMap(({ crop, fao_id, period, sections }) => {
    const trimmed = crop.trim();
    if (!trimmed) return [];
    const targets =
      sectionNames.length === 0
        ? [null]
        : sections === null
          ? sectionNames
          : sectionNames.filter((name) => sections.includes(name));
    return targets.map((section) => ({
      crop: trimmed,
      fao_id,
      period,
      section,
    }));
  });
}
