/**
 * Renders the weekly report as Markdown: summary line, the four board
 * columns with one-sentence reasons and rule labels, hints, and optionally
 * a sample table for the coach comparison. Pure function; all wording comes
 * from the i18n catalog.
 */
import { de, parseIsoWeek, type BoardColumn, type Decision, type EngineResult } from '@winner-lab/engine';
import { reportDe as t } from './i18n/de';
import { pickSample } from './sample';

export interface ReportMeta {
  accountName: string;
  currency: string;
  /** Label of the target event, e.g. "Käufe"; defaults to "Conversions". */
  targetEventLabel?: string;
  sourceLabel: string;
  /** Extra hints, already translated, e.g. skipped CSV rows. */
  notes?: string[];
  /** Number of decisions for the coach sample; 0 or undefined for none. */
  sampleSize?: number;
}

const COLUMNS: BoardColumn[] = ['stop', 'scale', 'iterate', 'test'];

/** Escapes text for a Markdown table cell. */
export function cell(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

const row = (cells: string[]) => `| ${cells.join(' | ')} |`;

function rateCell(d: Decision): string {
  if (d.kpis.isVideo && d.kpis.hookRate7d !== null) return t.hookRate(d.kpis.hookRate7d);
  if (d.kpis.ctr7d !== null) return t.ctr(d.kpis.ctr7d);
  return t.noValue;
}

function decisionTable(decisions: Decision[], currency: string): string {
  const money = (n: number | null) => (n === null ? t.noValue : t.money(n, currency));
  const lines = [row(t.tableHeader), '|---|---:|---:|---:|---|---|'];
  for (const d of decisions) {
    lines.push(
      row([
        `**${cell(d.adName)}**<br>${cell(t.adId(d.adId))}`,
        money(d.kpis.spendTotal),
        money(d.kpis.cpaTotal),
        rateCell(d),
        cell(de.formatReason(d.reason, currency)),
        de.RULE_LABEL[d.ruleKey],
      ]),
    );
  }
  return lines.join('\n');
}

function summaryTable(result: EngineResult, currency: string): string {
  const s = result.summary;
  const money = (n: number) => t.money(n, currency);
  const cpa = s.cpa === null ? t.cpaNone(money(s.targetCpa)) : t.cpaValue(money(s.cpa), money(s.targetCpa), s.cpaOnTarget === true);
  const band = t.mixBand(s.newConceptShareMin, s.newConceptShareMax);
  let mix: string;
  if (s.mixStatus === 'unknown') mix = t.mixUnknown(band);
  else if (s.mixStatus === 'no_new_ads') mix = t.mixNoNewAds(band);
  else mix = t.mixValue(s.newConcepts, s.newAds, s.newConceptShare ?? 0, band, de.MIX_LABEL[s.mixStatus]);
  return [row(t.summaryHeader), '|---|---|---|---|', row([money(s.spend), t.number(s.conversions, 2), cpa, mix])].join('\n');
}

function sampleSection(result: EngineResult, size: number, currency: string): string {
  const sample = pickSample(result.decisions, size, result.summary.week);
  const lines = [`## ${t.sampleTitle}`, '', t.sampleIntro, '', row(t.sampleHeader), '|---|---|---|---|---|---|'];
  sample.forEach((d, i) => {
    lines.push(
      row([
        String(i + 1),
        cell(d.adName),
        t.sampleRecommendation(de.COLUMN_LABEL[d.column], de.RULE_LABEL[d.ruleKey]),
        cell(de.formatReason(d.reason, currency)),
        ' ',
        ' ',
      ]),
    );
  });
  if (sample.length < size) lines.push('', t.sampleShort(sample.length));
  return lines.join('\n');
}

export function renderWeeklyReport(result: EngineResult, meta: ReportMeta): string {
  const s = result.summary;
  const week = parseIsoWeek(s.week);
  const out: string[] = [];
  out.push(`# ${t.title(week.week, week.year, meta.accountName)}`);
  out.push('');
  out.push(
    t.headerLine({
      start: s.start,
      end: s.end,
      targetEvent: meta.targetEventLabel ?? t.defaultTargetEvent,
      targetCpa: t.money(s.targetCpa, meta.currency),
      source: meta.sourceLabel,
      dataFrom: result.dataRange?.from ?? null,
      dataTo: result.dataRange?.to ?? null,
    }),
  );
  out.push('');
  out.push(summaryTable(result, meta.currency));

  const hints = [...result.warnings.map(de.formatWarning), ...(meta.notes ?? [])];
  if (hints.length > 0) {
    out.push('');
    out.push(`> **${t.hintsTitle}**`);
    for (const h of hints) out.push(`> - ${h}`);
  }

  for (const column of COLUMNS) {
    const list = result.decisions.filter((d) => d.column === column);
    out.push('');
    out.push(`## ${t.columnTitle(de.COLUMN_LABEL[column], list.length)}`);
    out.push('');
    out.push(list.length > 0 ? decisionTable(list, meta.currency) : `_${t.emptyColumn}_`);
  }

  const unrated = result.decisions.filter((d) => d.column === 'unrated');
  if (unrated.length > 0) {
    out.push('');
    out.push(`## ${t.columnTitle(de.COLUMN_LABEL.unrated, unrated.length)}`);
    out.push('');
    out.push(decisionTable(unrated, meta.currency));
  }

  out.push('');
  out.push(t.activity(s.activeAds, s.inactiveAds));

  if (meta.sampleSize && meta.sampleSize > 0) {
    out.push('');
    out.push(sampleSection(result, meta.sampleSize, meta.currency));
  }
  out.push('');
  return out.join('\n');
}
