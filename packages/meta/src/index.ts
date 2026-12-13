export * from './types';
export * from './fields';
export { MetaClient, MetaApiError, normalizeAccountId, redactSecrets } from './client';
export type { DateWindow, RawAd, RawInsightsRow, RawActionStat, MetaClientOptions } from './client';
export { buildApiSnapshot, normalizeAd, normalizeInsightsRow, summarizeActionTypes, NormalizeError } from './normalize';
export type { ActionTypeSummary } from './normalize';
export { importAdsManagerCsv, normalizeHeader, detectDelimiter, COLUMN_ALIASES, COLUMN_LABEL_DE } from './csv';
export type { CsvImportOptions, CsvImportResult, CsvIssue, CanonicalColumn, CsvDetected } from './csv';
export { formatCsvIssueDe } from './i18n/de';
