/**
 * End-to-end check with the synthetic demo account: CSV export plus config
 * through the engine into the report. Every ad in the demo is built to hit
 * exactly one rule in week 2026-W50 (see scripts/generate-demo-csv.mjs).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evaluateWeek } from '@winner-lab/engine';
import { parseAccountConfig } from '../src/config';
import { snapshotFromCsv, toEngineInput } from '../src/data';
import { renderWeeklyReport } from '../src/markdown';

const read = (name: string) => readFileSync(new URL(`../demo/${name}`, import.meta.url), 'utf8');

const parsed = parseAccountConfig(JSON.parse(read('demo-account.json')));
if (!parsed.ok) throw new Error('demo config invalid');
const loaded = snapshotFromCsv(read('demo-export.csv'), parsed.config);
if (!loaded.ok) throw new Error('demo csv invalid');
const result = evaluateWeek(toEngineInput(loaded.snapshot, parsed.config, parsed.rules, '2026-W50'));
const byId = new Map(result.decisions.map((d) => [d.adId.slice(-3), d]));

describe('demo account, week 2026-W50', () => {
  it.each([
    ['001', 'scale', 'scale', 'scale'],
    ['002', 'iterate', 'iterate', 'fatigue'],
    ['003', 'kill', 'stop', 'kill_no_result'],
    ['004', 'kill', 'stop', 'kill_too_expensive'],
    ['005', 'kill', 'stop', 'kill_deterioration'],
    ['006', 'testing', 'test', 'test_budget'],
    ['007', 'winner', 'test', 'winner'],
    ['008', 'testing', 'test', 'test_budget'],
    ['009', 'fatigue', 'stop', 'fatigue'],
    ['011', 'testing', 'test', 'test_budget'],
    ['012', 'testing', 'test', 'test_budget'],
  ])('ad %s: status %s in column %s by rule %s', (id, status, column, ruleKey) => {
    expect(byId.get(id)).toMatchObject({ status, column, ruleKey });
  });

  it('distinguishes the reasons inside the test column', () => {
    expect(byId.get('006')!.reason.key).toBe('testing_in_budget');
    expect(byId.get('008')!.reason.key).toBe('testing_budget_used');
  });

  it('gives the inactive ad no decision', () => {
    expect(byId.has('010')).toBe(false);
    expect(result.summary.activeAds).toBe(11);
    expect(result.summary.inactiveAds).toBe(1);
  });

  it('counts the creative mix: 4 new ads, 2 of them iterations', () => {
    expect(result.summary).toMatchObject({ newAds: 4, newConcepts: 2, iterations: 2, newConceptShare: 0.5, mixStatus: 'within' });
  });

  it('has no warnings for complete data with known parents', () => {
    expect(result.warnings).toEqual([]);
    expect(loaded.warnings).toEqual([]);
  });

  it('renders a report with all four columns filled', () => {
    const md = renderWeeklyReport(result, {
      accountName: parsed.config.name,
      currency: 'EUR',
      targetEventLabel: parsed.config.targetEventLabel,
      sourceLabel: 'CSV-Export',
      sampleSize: 10,
    });
    expect(md).toContain('## Stoppen (4)');
    expect(md).toContain('## Skalieren (1)');
    expect(md).toContain('## Iterieren (1)');
    expect(md).toContain('## Weiter testen (5)');
    expect(md.split('\n').filter((l) => /^\| \d+ \|/.test(l))).toHaveLength(10);
  });
});
