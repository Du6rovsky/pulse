import type {
    ErrData, WebhookDeleteData, WebhookRotateData, WebhookSetData, WebhookStatusData, WebhookTestData,
} from "@shared";
import {emptyWebhook} from "../utils/webhook.util";
import {clearSignalsWebhook} from "./signals.svelte";
import {request} from "../utils/ws.util";
import {me} from "./me.svelte";

export const webhook = $state({
    ...emptyWebhook(),
    loaded: false,
    busy: false,
    testing: false,
});

let seq = 0;

function applyStatus(d: WebhookStatusData): void {
    webhook.configured = d.configured;
    webhook.urlMaskedOrHost = d.urlMaskedOrHost;
    webhook.enabled = d.enabled;
    webhook.pausedReason = d.pausedReason;
    webhook.failStreak = d.failStreak;
    webhook.lastStatus = d.lastStatus;
    webhook.lastMs = d.lastMs;
    webhook.lastAt = d.lastAt;
    webhook.loaded = true;
}

export function resetWebhook(): void {
    seq++;
    Object.assign(webhook, emptyWebhook(), {loaded: false, busy: false, testing: false});
}

export async function loadWebhook(): Promise<boolean> {
    if (!me.pro) {
        resetWebhook();
        return false;
    }
    const n = ++seq;
    try {
        const d = await request<WebhookStatusData>('wh.get');
        if (n !== seq || !me.pro) return false;
        applyStatus(d);
        return true;
    } catch {
        return false;
    }
}

export type WebhookSaveResult =
    | {ok: true; secret?: string; err?: undefined}
    | {ok: false; secret?: undefined; err: Partial<ErrData>};

export async function saveWebhook(url: string): Promise<WebhookSaveResult> {
    if (!me.pro || webhook.busy) return {ok: false, err: {code: 'PRO_REQUIRED', message: ''}};
    webhook.busy = true;
    try {
        const d = await request<WebhookSetData>('wh.set', {url: url.trim()});
        seq++;
        applyStatus(d);
        return {ok: true, secret: d.secret};
    } catch (e) {
        return {ok: false, err: (e ?? {}) as Partial<ErrData>};
    } finally {
        webhook.busy = false;
    }
}

export async function toggleWebhook(enabled: boolean): Promise<WebhookSaveResult> {
    if (!me.pro || !webhook.configured || webhook.busy) return {ok: false, err: {code: 'WH_NOT_CONFIGURED', message: ''}};
    webhook.busy = true;
    try {
        const d = await request<WebhookSetData>('wh.set', {enabled});
        seq++;
        applyStatus(d);
        return {ok: true};
    } catch (e) {
        return {ok: false, err: (e ?? {}) as Partial<ErrData>};
    } finally {
        webhook.busy = false;
    }
}

export type WebhookRotateResult =
    | {ok: true; secret: string; err?: undefined}
    | {ok: false; secret?: undefined; err: Partial<ErrData>};

export async function rotateWebhook(): Promise<WebhookRotateResult> {
    if (!me.pro || !webhook.configured || webhook.busy) return {ok: false, err: {code: 'WH_NOT_CONFIGURED', message: ''}};
    webhook.busy = true;
    try {
        const d = await request<WebhookRotateData>('wh.rotate');
        return {ok: true, secret: d.secret};
    } catch (e) {
        return {ok: false, err: (e ?? {}) as Partial<ErrData>};
    } finally {
        webhook.busy = false;
    }
}

export async function deleteWebhook(): Promise<WebhookSaveResult> {
    if (!me.pro || webhook.busy) return {ok: false, err: {code: 'PRO_REQUIRED', message: ''}};
    webhook.busy = true;
    try {
        await request<WebhookDeleteData>('wh.delete');
        seq++;
        applyStatus(emptyWebhook());
        clearSignalsWebhook();
        return {ok: true};
    } catch (e) {
        return {ok: false, err: (e ?? {}) as Partial<ErrData>};
    } finally {
        webhook.busy = false;
    }
}

export type WebhookTestResult =
    | {ok: true; data: WebhookTestData; err?: undefined}
    | {ok: false; data?: undefined; err: Partial<ErrData>};

export async function testWebhook(): Promise<WebhookTestResult> {
    if (!me.pro || !webhook.configured || webhook.testing) return {ok: false, err: {code: 'WH_NOT_CONFIGURED', message: ''}};
    webhook.testing = true;
    try {
        const data = await request<WebhookTestData>('wh.test');
        webhook.lastStatus = data.status;
        webhook.lastMs = data.ms;
        webhook.lastAt = Date.now();
        return {ok: true, data};
    } catch (e) {
        return {ok: false, err: (e ?? {}) as Partial<ErrData>};
    } finally {
        webhook.testing = false;
    }
}
