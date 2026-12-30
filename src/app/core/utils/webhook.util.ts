import type {ErrData, WebhookStatusData, WebhookTestData} from "@shared";

const MAX_URL_LENGTH = 2048;
const ALLOWED_PORTS = new Set(['', '443', '8443']);

export type WebhookUrlErrKey = 'WH_ERR_HTTPS' | 'WH_ERR_URL';

export interface WebhookErrMsg {
    key: string;
    values?: Record<string, string | number>;
    raw?: string;
}

export interface WebhookCallDisplay {
    ok: boolean;
    key: string;
    values: Record<string, string | number>;
}

export function emptyWebhook(): WebhookStatusData {
    return {
        configured: false,
        urlMaskedOrHost: null,
        enabled: false,
        pausedReason: null,
        failStreak: 0,
        lastStatus: null,
        lastMs: null,
        lastAt: null,
    };
}

export function webhookUrlError(raw: string): WebhookUrlErrKey | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.length > MAX_URL_LENGTH || /[\s\x00-\x1f\x7f]/.test(trimmed)) return 'WH_ERR_URL';

    let url: URL;
    try {
        url = new URL(trimmed);
    } catch {
        return trimmed.toLowerCase().startsWith('https://') ? 'WH_ERR_URL' : 'WH_ERR_HTTPS';
    }

    if (url.protocol !== 'https:') return 'WH_ERR_HTTPS';
    if (url.username !== '' || url.password !== '' || !url.hostname) return 'WH_ERR_URL';
    if (!ALLOWED_PORTS.has(url.port)) return 'WH_ERR_URL';
    return null;
}

export function canSaveWebhookUrl(raw: string): boolean {
    return raw.trim().length > 0 && webhookUrlError(raw) === null;
}

export function webhookErrMsg(err: Partial<ErrData> | null | undefined): WebhookErrMsg {
    switch (err?.code) {
        case 'WH_INVALID_URL':
            return {key: 'WH_ERR_URL'};
        case 'WH_SSRF_BLOCKED':
            return {key: 'WH_ERR_SSRF'};
        case 'WH_NOT_CONFIGURED':
            return {key: 'WH_ERR_NOT_CONFIGURED'};
        case 'RATE_LIMIT':
            return {key: 'WH_ERR_RATE_LIMIT', values: {s: err.retryIn ?? 5}};
        case 'PRO_REQUIRED':
            return err.message ? {key: '', raw: err.message} : {key: 'WH_ERR_GENERIC'};
        case 'OFFLINE':
        case 'TIMEOUT':
        case 'CLOSED':
            return {key: 'WH_ERR_OFFLINE'};
        default:
            return err?.message ? {key: '', raw: err.message} : {key: 'WH_ERR_GENERIC'};
    }
}

export function formatWebhookCall(status: number, ms: number | null, error?: string): WebhookCallDisplay {
    const msVal = ms ?? 0;
    if (status >= 200 && status <= 299) {
        return {ok: true, key: 'WH_RES_OK', values: {status, ms: msVal}};
    }
    if (error === 'timeout') {
        return {ok: false, key: 'WH_RES_TIMEOUT', values: {ms: msVal}};
    }
    if (error === 'redirect_not_allowed' || (status >= 300 && status <= 399)) {
        return {ok: false, key: 'WH_RES_REDIRECT', values: {status, ms: msVal}};
    }
    if (error === 'ssrf_blocked') {
        return {ok: false, key: 'WH_RES_SSRF', values: {}};
    }
    if (error === 'invalid_url') {
        return {ok: false, key: 'WH_ERR_URL', values: {}};
    }
    if (status === 0) {
        return {ok: false, key: 'WH_RES_NETWORK', values: {ms: msVal}};
    }
    return {ok: false, key: 'WH_RES_HTTP', values: {status, ms: msVal}};
}

export function formatWebhookTest(res: WebhookTestData): WebhookCallDisplay {
    return formatWebhookCall(res.status, res.ms, res.error);
}
