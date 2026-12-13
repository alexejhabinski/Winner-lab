/**
 * German messages (Du-Form) for issues a customer can see, e.g. when the
 * CSV upload in the web app fails. Keys are issue codes.
 */
import type { CsvIssue } from '../csv';

type Formatter = (issue: CsvIssue) => string;

const at = (issue: CsvIssue) => (issue.row !== undefined ? `Zeile ${issue.row}: ` : '');

export const csvMessagesDe: Record<CsvIssue['code'], Formatter> = {
  empty_file: () => 'Die Datei ist leer. Exportiere den Bericht im Werbeanzeigenmanager erneut.',
  missing_column: (i) =>
    `Die Spalte "${i.column}" fehlt. Füge sie im Werbeanzeigenmanager zum Bericht hinzu und exportiere erneut.`,
  conversion_column_not_found: (i) =>
    `Die Conversion-Spalte "${i.column}" gibt es in der Datei nicht. Prüfe den Namen in den Kontoeinstellungen.`,
  invalid_number: (i) => `${at(i)}"${i.value}" in Spalte "${i.column}" ist keine gültige Zahl.`,
  mixed_decimal_separators: () =>
    'Die Zahlen in der Datei nutzen Punkt und Komma als Dezimaltrennzeichen gemischt. Exportiere die Datei erneut, ohne sie in Excel zu bearbeiten.',
  invalid_date: (i) => `${at(i)}"${i.value}" ist kein gültiges Datum. Erwartet wird z. B. 2026-12-01 oder 01.12.2026.`,
  duplicate_row: (i) =>
    `${at(i)}Die Anzeige ${i.value} kommt für diesen Tag doppelt vor. Entferne im Bericht alle Aufschlüsselungen außer "Tag".`,
  skipped_row_without_ad_id: (i) => `${at(i)}Zeile ohne Anzeigen-ID übersprungen (vermutlich eine Summenzeile).`,
  no_data_rows: () => 'Die Datei enthält keine Anzeigen-Zeilen. Prüfe, ob der Bericht auf Anzeigenebene und nach Tag aufgeschlüsselt ist.',
};

export function formatCsvIssueDe(issue: CsvIssue): string {
  return csvMessagesDe[issue.code](issue);
}
