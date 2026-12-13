/**
 * Read-only Meta Marketing API client.
 *
 * The client knows GET requests only. There is deliberately no method that
 * can create, update or delete anything in an ad account (docs/plan.md,
 * "Nur lesen").
 */
import { createHmac } from 'node:crypto';
import {
  AD_FIELDS,
  INSIGHTS_FIELDS,
  META_API_VERSION_DEFAULT,
  META_GRAPH_HOST,
  RATE_LIMIT_ERROR_CODES,
  USAGE_HEADER_PATTERN,
} from './fields';

export interface MetaClientOptions {
  accessToken: string;
  /** Enables appsecret_proof on every request. Recommended. */
  appSecret?: string;
  apiVersion?: string;
  fetch?: typeof fetch;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  maxRetries?: number;
  /** Base delay for exponential backoff on throttling. */
  retryBaseMs?: number;
  /** Page size for list endpoints. */
  pageSize?: number;
}

export type DateWindow =
  | { datePreset: 'last_3d' | 'last_7d' | 'last_14d' | 'last_28d' | 'last_30d' | 'last_90d' | 'yesterday' }
  | { since: string; until: string };

/** Raw AdsActionStats entry. Values arrive as strings. */
export interface RawActionStat {
  action_type: string;
  value: string;
  [windowKey: string]: string;
}

export interface RawInsightsRow {
  ad_id?: string;
  ad_name?: string;
  adset_name?: string;
  campaign_name?: string;
  account_currency?: string;
  date_start?: string;
  date_stop?: string;
  spend?: string;
  impressions?: string;
  reach?: string;
  actions?: RawActionStat[];
  action_values?: RawActionStat[];
  outbound_clicks?: RawActionStat[];
  video_thruplay_watched_actions?: RawActionStat[];
}

export interface RawAd {
  id: string;
  name?: string;
  effective_status?: string;
  created_time?: string;
  source_ad_id?: string;
  campaign?: { name?: string; id?: string };
  adset?: { name?: string; id?: string };
  creative?: { thumbnail_url?: string; id?: string };
}

interface GraphPage<T> {
  data: T[];
  paging?: { next?: string; cursors?: { after?: string } };
}

interface GraphErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    is_transient?: boolean;
    fbtrace_id?: string;
  };
}

export class MetaApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | undefined,
    readonly subcode: number | undefined,
    readonly fbtraceId: string | undefined,
  ) {
    super(message);
    this.name = 'MetaApiError';
  }

  get isRateLimit(): boolean {
    return this.code !== undefined && RATE_LIMIT_ERROR_CODES.has(this.code);
  }
}

/** Replaces token-like query values so they never end up in logs. */
export function redactSecrets(text: string): string {
  return text.replace(/(access_token|appsecret_proof|client_secret)=[^&\s"']+/gi, '$1=***');
}

export function normalizeAccountId(accountId: string): string {
  const trimmed = accountId.trim();
  const id = trimmed.startsWith('act_') ? trimmed.slice(4) : trimmed;
  if (!/^\d+$/.test(id)) {
    throw new Error(`Ungültige Ad-Account-ID "${accountId}". Erwartet: act_<Ziffern> oder nur Ziffern.`);
  }
  return `act_${id}`;
}

export class MetaClient {
  private readonly accessToken: string;
  private readonly appSecretProof: string | undefined;
  private readonly apiVersion: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly maxRetries: number;
  private readonly retryBaseMs: number;
  private readonly pageSize: number;

  /** Usage headers of the most recent response, for the spike report. */
  lastUsageHeaders: Record<string, string> = {};
  requestCount = 0;

  constructor(options: MetaClientOptions) {
    if (!options.accessToken) throw new Error('META_ACCESS_TOKEN fehlt.');
    this.accessToken = options.accessToken;
    this.appSecretProof = options.appSecret
      ? createHmac('sha256', options.appSecret).update(options.accessToken).digest('hex')
      : undefined;
    this.apiVersion = options.apiVersion ?? META_API_VERSION_DEFAULT;
    if (!/^v\d+\.\d+$/.test(this.apiVersion)) {
      throw new Error(`Ungültige API-Version "${this.apiVersion}". Erwartet z. B. v27.0.`);
    }
    this.fetchImpl = options.fetch ?? globalThis.fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.maxRetries = options.maxRetries ?? 5;
    this.retryBaseMs = options.retryBaseMs ?? 2000;
    this.pageSize = options.pageSize ?? 500;
  }

  /** Daily ad-level insights for one ad account, all pages. */
  async getAdInsightsDaily(accountId: string, window: DateWindow): Promise<RawInsightsRow[]> {
    const params: Record<string, string> = {
      level: 'ad',
      time_increment: '1',
      fields: INSIGHTS_FIELDS.join(','),
      limit: String(this.pageSize),
    };
    if ('datePreset' in window) {
      params.date_preset = window.datePreset;
    } else {
      assertIsoDate(window.since);
      assertIsoDate(window.until);
      params.time_range = JSON.stringify({ since: window.since, until: window.until });
    }
    return this.getAllPages<RawInsightsRow>(`${normalizeAccountId(accountId)}/insights`, params);
  }

  /** All ads of an ad account with name, status, creative thumbnail, campaign and ad set. */
  async getAds(accountId: string): Promise<RawAd[]> {
    return this.getAllPages<RawAd>(`${normalizeAccountId(accountId)}/ads`, {
      fields: AD_FIELDS,
      limit: String(this.pageSize),
    });
  }

  /** Basic ad account info, used by the spike to confirm access. */
  async getAdAccount(accountId: string): Promise<{ id: string; name?: string; currency?: string; timezone_name?: string }> {
    const url = this.buildUrl(normalizeAccountId(accountId), { fields: 'id,name,currency,timezone_name' });
    return this.get(url);
  }

  private async getAllPages<T>(path: string, params: Record<string, string>): Promise<T[]> {
    const rows: T[] = [];
    let url: URL | undefined = this.buildUrl(path, params);
    while (url) {
      const page: GraphPage<T> = await this.get<GraphPage<T>>(url);
      rows.push(...(page.data ?? []));
      url = page.paging?.next ? this.followNext(page.paging.next) : undefined;
    }
    return rows;
  }

  private buildUrl(path: string, params: Record<string, string>): URL {
    const url = new URL(`https://${META_GRAPH_HOST}/${this.apiVersion}/${path}`);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return url;
  }

  /** Paging URLs come from Meta; only follow them to the Graph host and re-sign them ourselves. */
  private followNext(next: string): URL {
    const url = new URL(next);
    if (url.protocol !== 'https:' || url.hostname !== META_GRAPH_HOST) {
      throw new Error(`Unerwartete Paging-URL zu ${url.hostname}, Abbruch zum Schutz des Tokens.`);
    }
    url.searchParams.delete('access_token');
    url.searchParams.delete('appsecret_proof');
    return url;
  }

  private async get<T>(url: URL): Promise<T> {
    const signed = new URL(url);
    signed.searchParams.set('access_token', this.accessToken);
    if (this.appSecretProof) signed.searchParams.set('appsecret_proof', this.appSecretProof);

    for (let attempt = 0; ; attempt++) {
      this.requestCount++;
      let response: Response;
      try {
        response = await this.fetchImpl(signed, { method: 'GET', headers: { Accept: 'application/json' } });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        throw new Error(`Netzwerkfehler bei Meta: ${redactSecrets(message)}`);
      }
      this.captureUsageHeaders(response.headers);

      const text = await response.text();
      let body: unknown;
      try {
        body = text ? JSON.parse(text) : {};
      } catch {
        throw new MetaApiError(
          `Meta antwortete ohne gültiges JSON (HTTP ${response.status}).`,
          response.status,
          undefined,
          undefined,
          undefined,
        );
      }

      if (response.ok && !(body as GraphErrorBody).error) return body as T;

      const err = (body as GraphErrorBody).error ?? {};
      const apiError = new MetaApiError(
        redactSecrets(`Meta API Fehler (HTTP ${response.status}, Code ${err.code ?? '?'}): ${err.message ?? 'unbekannt'}`),
        response.status,
        err.code,
        err.error_subcode,
        err.fbtrace_id,
      );
      const retryable = apiError.isRateLimit || err.is_transient === true || response.status >= 500;
      if (!retryable || attempt >= this.maxRetries) throw apiError;
      const jitter = Math.floor(Math.random() * 250);
      await this.sleep(this.retryBaseMs * 2 ** attempt + jitter);
    }
  }

  private captureUsageHeaders(headers: Headers): void {
    const usage: Record<string, string> = {};
    headers.forEach((value, key) => {
      if (USAGE_HEADER_PATTERN.test(key)) usage[key.toLowerCase()] = value;
    });
    if (Object.keys(usage).length > 0) this.lastUsageHeaders = usage;
  }
}

function assertIsoDate(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error(`Ungültiges Datum "${value}", erwartet YYYY-MM-DD.`);
  }
}
