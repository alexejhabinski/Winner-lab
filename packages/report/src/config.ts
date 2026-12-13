/**
 * Per-account configuration for the weekly report. Lives in
 * config/accounts/<account>.json (gitignored, contains customer data);
 * config/accounts/example.json shows the format.
 */
import { resolveRules, type RuleError, type RuleSet } from '@winner-lab/engine';

export interface AccountConfig {
  /** Display name in the report. */
  name: string;
  /** Meta ad account for the API source, e.g. act_123. */
  metaAccountId?: string;
  /** Currency for amounts; falls back to the data, then EUR. */
  currency?: string;
  /** Label of the target event in the report, e.g. "Käufe" or "Leads". */
  targetEventLabel?: string;
  /** Meta action_type of the target event for the API source. */
  conversionActionType?: string;
  csv?: {
    conversionColumn?: string;
    conversionValueColumn?: string;
    decimalSeparator?: '.' | ',' | 'auto';
  };
  /** Rule overrides; targetCpa is required. */
  rules: Partial<RuleSet> & { targetCpa: number };
  /** Iterations: ad id to parent ad id. Omit while unknown. */
  parents?: Record<string, string>;
}

/** Config problems as code plus parameters; i18n/de.ts turns them into text. */
export type ConfigIssue =
  | { code: 'not_object' }
  | { code: 'required' | 'not_string' | 'not_object_field' | 'invalid_currency' | 'invalid_decimal_separator' | 'invalid_parents'; field: string }
  | { code: 'rules_missing' }
  | { code: 'rule'; error: RuleError };

export type ConfigResult = { ok: true; config: AccountConfig; rules: RuleSet } | { ok: false; errors: ConfigIssue[] };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const optionalString = (v: unknown) => v === undefined || typeof v === 'string';

export function parseAccountConfig(raw: unknown): ConfigResult {
  const errors: ConfigIssue[] = [];
  if (!isRecord(raw)) return { ok: false, errors: [{ code: 'not_object' }] };

  if (typeof raw.name !== 'string' || raw.name.trim() === '') errors.push({ code: 'required', field: 'name' });
  for (const key of ['metaAccountId', 'currency', 'targetEventLabel', 'conversionActionType'] as const) {
    if (!optionalString(raw[key])) errors.push({ code: 'not_string', field: key });
  }
  if (typeof raw.currency === 'string' && !/^[A-Z]{3}$/.test(raw.currency)) errors.push({ code: 'invalid_currency', field: 'currency' });
  if (raw.csv !== undefined) {
    if (!isRecord(raw.csv)) errors.push({ code: 'not_object_field', field: 'csv' });
    else {
      for (const key of ['conversionColumn', 'conversionValueColumn'] as const) {
        if (!optionalString(raw.csv[key])) errors.push({ code: 'not_string', field: `csv.${key}` });
      }
      const sep = raw.csv.decimalSeparator;
      if (sep !== undefined && sep !== '.' && sep !== ',' && sep !== 'auto') errors.push({ code: 'invalid_decimal_separator', field: 'csv.decimalSeparator' });
    }
  }
  if (raw.parents !== undefined) {
    if (!isRecord(raw.parents) || !Object.values(raw.parents).every((v) => typeof v === 'string')) {
      errors.push({ code: 'invalid_parents', field: 'parents' });
    }
  }

  let rules: RuleSet | undefined;
  if (!isRecord(raw.rules)) {
    errors.push({ code: 'rules_missing' });
  } else {
    const resolved = resolveRules(raw.rules as Partial<RuleSet>);
    if (resolved.ok) rules = resolved.rules;
    else errors.push(...resolved.errors.map((error): ConfigIssue => ({ code: 'rule', error })));
  }

  if (errors.length > 0 || !rules) return { ok: false, errors };
  return { ok: true, config: raw as unknown as AccountConfig, rules };
}
