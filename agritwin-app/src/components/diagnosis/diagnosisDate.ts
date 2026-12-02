/** The server sends UTC dates without a zone. */
export function formatDiagnosisDate(value: string, language: string): string {
  return new Date(`${value}Z`).toLocaleString(language, {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
