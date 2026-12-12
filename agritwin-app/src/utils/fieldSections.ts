export function nextFieldSectionName(
  sections: { name: string }[],
  label: (number: number) => string,
): string {
  const used = new Set(sections.map((section) => section.name));
  let number = 1;
  while (used.has(label(number))) number += 1;
  return label(number);
}
