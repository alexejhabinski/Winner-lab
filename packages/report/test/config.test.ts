import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAccountConfig } from '../src/config';
import { formatConfigIssue } from '../src/i18n/de';

const example = JSON.parse(readFileSync(new URL('../../../config/accounts/example.json', import.meta.url), 'utf8'));

describe('parseAccountConfig', () => {
  it('accepts the example config and fills rule defaults', () => {
    const result = parseAccountConfig(example);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.config.name).toBe('Beispielkunde GmbH');
    expect(result.rules.targetCpa).toBe(40);
    expect(result.rules.testBudgetMultiplier).toBe(3);
    expect(result.rules.scaleConsecutiveDays).toBe(7);
  });

  it('accepts a minimal config with only name and target CPA', () => {
    const result = parseAccountConfig({ name: 'Kunde', rules: { targetCpa: 25.5 } });
    expect(result.ok).toBe(true);
  });

  it('rejects non-objects', () => {
    expect(parseAccountConfig([])).toEqual({ ok: false, errors: [{ code: 'not_object' }] });
    expect(parseAccountConfig(null)).toEqual({ ok: false, errors: [{ code: 'not_object' }] });
  });

  it('reports missing name and rules as codes', () => {
    const result = parseAccountConfig({});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([{ code: 'required', field: 'name' }, { code: 'rules_missing' }]);
  });

  it('reports wrong field types', () => {
    const result = parseAccountConfig({
      name: 'Kunde',
      currency: 'euro',
      metaAccountId: 123,
      csv: { conversionColumn: 5, decimalSeparator: ';' },
      parents: { a: 1 },
      rules: { targetCpa: 40 },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual([
      { code: 'not_string', field: 'metaAccountId' },
      { code: 'invalid_currency', field: 'currency' },
      { code: 'not_string', field: 'csv.conversionColumn' },
      { code: 'invalid_decimal_separator', field: 'csv.decimalSeparator' },
      { code: 'invalid_parents', field: 'parents' },
    ]);
  });

  it('passes rule errors through from the engine', () => {
    const result = parseAccountConfig({ name: 'Kunde', rules: { targetCpa: 0 } });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ code: 'rule', error: { field: 'targetCpa', code: 'not_positive' } });
  });
});

describe('formatConfigIssue', () => {
  it('turns every code into a German sentence', () => {
    expect(formatConfigIssue({ code: 'not_object' })).toBe('Die Konfiguration muss ein JSON-Objekt sein.');
    expect(formatConfigIssue({ code: 'required', field: 'name' })).toBe('"name" fehlt.');
    expect(formatConfigIssue({ code: 'rules_missing' })).toContain('rules.targetCpa');
    expect(formatConfigIssue({ code: 'rule', error: { field: 'targetCpa', code: 'required' } })).toMatch(/^Regel: /);
  });
});
