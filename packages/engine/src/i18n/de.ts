/**
 * German texts (Du-Form) for decisions, labels and warnings. One sentence
 * per reason, plain language, no em dashes.
 */
import type { RuleError } from '../rules';
import type { BoardColumn, EngineWarning, FatigueSignal, MixStatus, Reason, RuleKey, RuleSet, Status } from '../types';

export function formatMoney(amount: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount);
}

export function formatPercent(share: number, digits = 0): string {
  return `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(share * 100)} %`;
}

export function formatNumber(value: number, digits = 0): string {
  return new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(value);
}

/** 07.12.2026 */
export function formatDateDe(date: string): string {
  const [y, m, d] = date.split('-');
  return `${d}.${m}.${y}`;
}

const plural = (n: number, one: string, many: string) => `${formatNumber(n, 2)} ${n === 1 ? one : many}`;
const conversions = (n: number) => plural(n, 'Conversion', 'Conversions');
const factor = (n: number) => `${formatNumber(n, 2)}x`;

export const COLUMN_LABEL: Record<BoardColumn, string> = {
  stop: 'Stoppen',
  scale: 'Skalieren',
  iterate: 'Iterieren',
  test: 'Weiter testen',
  unrated: 'Nicht bewertet',
};

export const STATUS_LABEL: Record<Status, string> = {
  testing: 'Im Test',
  kill: 'Stoppen',
  winner: 'Gewinner',
  scale: 'Skalieren',
  fatigue: 'Ermüdet',
  iterate: 'Iterieren',
  insufficient_data: 'Nicht bewertet',
};

export const RULE_LABEL: Record<RuleKey, string> = {
  test_budget: 'Testbudget',
  kill_no_result: 'Kein Ergebnis',
  kill_too_expensive: 'Zu teuer',
  kill_deterioration: 'Verschlechterung',
  winner: 'Gewinner',
  scale: 'Im Ziel',
  fatigue: 'Ermüdung',
  tracking_guard: 'Tracking prüfen',
};

export const METRIC_LABEL: Record<FatigueSignal['metric'], string> = {
  hook_rate: 'Hook Rate',
  ctr: 'CTR',
};

function fatigueFacts(f: FatigueSignal): string {
  return `${METRIC_LABEL[f.metric]} fiel nach ${f.runtimeDays} Tagen von ${formatPercent(f.best, 1)} auf ${formatPercent(f.last, 1)} (minus ${formatPercent(f.drop)})`;
}

export function formatReason(reason: Reason, currency = 'EUR'): string {
  const eur = (n: number) => formatMoney(n, currency);
  switch (reason.key) {
    case 'testing_in_budget':
      return `Im Test: ${eur(reason.spend)} von ${eur(reason.budget)} Testbudget ausgegeben (${formatPercent(reason.share)}), bisher ${conversions(reason.conversions)}.`;
    case 'testing_budget_used':
      if (reason.cpa !== null && reason.cpa <= reason.targetCpa) {
        return `Testbudget aufgebraucht und CPA ${eur(reason.cpa)} im Ziel, aber erst ${conversions(reason.conversions)} (Gewinner ab ${reason.winnerMinConversions}): weiter laufen lassen.`;
      }
      return `Testbudget aufgebraucht, CPA ${reason.cpa === null ? 'offen' : eur(reason.cpa)} über dem Ziel von ${eur(reason.targetCpa)}, aber unter der Stopp-Grenze: weiter beobachten.`;
    case 'kill_no_result':
      return `${eur(reason.spend)} ausgegeben ohne eine Conversion, die Grenze liegt bei ${eur(reason.threshold)} (${factor(reason.multiplier)} Ziel-CPA).`;
    case 'kill_too_expensive':
      return reason.cpa === null
        ? 'Volles Testbudget ausgegeben ohne eine Conversion.'
        : `CPA ${eur(reason.cpa)} nach vollem Testbudget, das ist mehr als ${factor(reason.multiplier)} das Ziel von ${eur(reason.targetCpa)}.`;
    case 'kill_deterioration': {
      const week = reason.weekCpa === null ? 'diese Woche keine Conversion' : `CPA diese Woche ${eur(reason.weekCpa)}`;
      const prev = reason.prevCpa === null ? 'ohne Conversion' : eur(reason.prevCpa);
      const base = `${week}, über dem Ziel von ${eur(reason.targetCpa)} und schlechter als letzte Woche (${prev})`;
      const sentence = base.charAt(0).toUpperCase() + base.slice(1);
      return reason.wasWinner ? `${sentence}; die Ad war ein Gewinner, also Iterationen davon testen.` : `${sentence}.`;
    }
    case 'winner':
      return `Gewinner mit ${conversions(reason.conversions)} zu ${eur(reason.cpa)} CPA (Ziel ${eur(reason.targetCpa)}): laufen lassen und skalieren, sobald ${reason.scaleDays} Tage am Stück im Ziel.`;
    case 'scale':
      return `${reason.days} Tage am Stück im Ziel mit ${eur(reason.cpa)} CPA (Ziel ${eur(reason.targetCpa)}): Budget schrittweise erhöhen.`;
    case 'iterate':
      return `Gewinner mit Ermüdung: ${fatigueFacts(reason.fatigue)}, jetzt neue Hooks, Formate oder Creator davon testen.`;
    case 'fatigue':
      return `${fatigueFacts(reason.fatigue)}, ohne dass die Ad ein Gewinner war.`;
    case 'tracking_guard':
      return `Im ganzen Account seit ${reason.days} Tagen keine Conversion für das Ziel-Event: erst das Tracking prüfen, bevor Ads gestoppt werden.`;
  }
}

export function formatWarning(warning: EngineWarning): string {
  switch (warning.code) {
    case 'data_incomplete':
      return `Die Daten reichen nur bis ${formatDateDe(warning.lastDate)}, die Woche endet am ${formatDateDe(warning.weekEnd)}. Fehlende Tage zählen als ohne Auslieferung.`;
    case 'no_data_in_week':
      return `Für ${warning.week} gibt es keine Daten.`;
    case 'tracking_suspect':
      return `Im ganzen Account gab es in den letzten ${warning.days} Tagen keine Conversion. Deshalb wird keine Ad gestoppt, bis das Tracking geprüft ist.`;
    case 'parents_unknown':
      return 'Parent-Ads sind noch nicht gepflegt, deshalb ist der Anteil neuer Konzepte unbekannt.';
  }
}

export const MIX_LABEL: Record<MixStatus, string> = {
  below: 'unter Ziel',
  within: 'im Ziel',
  above: 'über Ziel',
  no_new_ads: 'keine neuen Ads',
  unknown: 'unbekannt',
};

export const RULE_FIELD_LABEL: Record<keyof RuleSet, string> = {
  targetCpa: 'Ziel-CPA',
  testBudgetMultiplier: 'Testbudget (x Ziel-CPA)',
  killNoResultMultiplier: 'Stoppen ohne Ergebnis ab (x Ziel-CPA)',
  killExpensiveMultiplier: 'Stoppen wenn CPA über (x Ziel-CPA)',
  deteriorationMinWeekSpendMultiplier: 'Mindest-Spend der Woche für Verschlechterung (x Ziel-CPA)',
  winnerMinConversions: 'Mindest-Conversions für Gewinner',
  scaleConsecutiveDays: 'Tage am Stück im Ziel für Skalieren',
  scaleMode: 'Skalieren: Bewertung',
  fatigueMinRuntimeDays: 'Ermüdung ab Laufzeit (Tage)',
  fatigueWindowDays: 'Ermüdung: Zeitfenster (Tage)',
  fatigueDropShare: 'Ermüdung: Abfall gegen Bestwert',
  fatigueMinWindowImpressions: 'Ermüdung: Mindest-Impressionen je Zeitfenster',
  newConceptShareMin: 'Neue Konzepte mindestens',
  newConceptShareMax: 'Neue Konzepte höchstens',
  trackingGuardDays: 'Tracking-Schutz: Tage ohne Conversion',
  trackingGuard: 'Tracking-Schutz aktiv',
};

const RULE_ERROR_TEXT: Record<RuleError['code'], string> = {
  required: 'fehlt',
  not_positive: 'muss größer als 0 sein',
  not_integer: 'muss eine ganze Zahl sein',
  out_of_range: 'muss zwischen 0 und 100 % liegen',
  invalid_value: 'hat einen ungültigen Wert',
  min_above_max: 'darf nicht größer als der Höchstwert sein',
};

export function formatRuleError(error: RuleError): string {
  return `${RULE_FIELD_LABEL[error.field]} ${RULE_ERROR_TEXT[error.code]}.`;
}
