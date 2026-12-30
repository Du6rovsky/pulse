<script lang="ts">
    import {
        canSaveWebhookUrl, formatWebhookTest, webhookErrMsg, webhookUrlError, type WebhookCallDisplay,
    } from "../../core/utils/webhook.util";
    import {deleteWebhook, rotateWebhook, saveWebhook, testWebhook, webhook} from "../../core/store/webhook.svelte";
    import {canReachServer} from "../../core/store/connection.svelte";
    import {addRippleEffect} from "../../core/utils/toolbox.util";
    import Popup from "./popup-tmpl.component.svelte";
    import Loader from "./loader.svelte";
    import {onDestroy, untrack} from "svelte";
    import {_} from "../../core/utils/i18";
    import type {ErrData} from "@shared";

    type Props = {
        isShow: boolean;
        onback: () => void;
        onclose: () => void;
    }

    let {
        isShow,
        onback,
        onclose,
    }: Props = $props();

    const COPIED_MS = 1400;
    const BTN_SEC = 'h-11 rounded-lg border border-fort-300 text-sm-4 font-light';

    let url = $state('');
    let secret = $state('');
    let copied = $state(false);
    let copiedTimer: ReturnType<typeof setTimeout>;
    let serverErr = $state('');
    let testResult = $state<WebhookCallDisplay | null>(null);
    let testErr = $state('');
    let confirmDelete = $state(false);
    let action = $state<'save' | 'rotate' | 'delete' | null>(null);

    let online = $derived(canReachServer());
    let clientErrKey = $derived(webhookUrlError(url));
    let canSave = $derived(canSaveWebhookUrl(url) && online && !webhook.busy);
    let urlNote = $derived(clientErrKey ? $_(clientErrKey) : serverErr);
    let hasUrlErr = $derived(Boolean(urlNote));

    $effect(() => {
        if (!isShow) {
            untrack(() => {
                secret = '';
                url = '';
                serverErr = '';
                testResult = null;
                testErr = '';
                confirmDelete = false;
                action = null;
                copied = false;
                clearTimeout(copiedTimer);
            });
        }
    });

    onDestroy(() => clearTimeout(copiedTimer));

    function resolveErr(err: Partial<ErrData>): string {
        const m = webhookErrMsg(err);
        return m.key ? $_(m.key, m.values ? {values: m.values} : undefined) : (m.raw ?? '');
    }

    function onUrlInput(e: Event) {
        url = (e.currentTarget as HTMLInputElement).value;
        serverErr = '';
    }

    async function save() {
        if (!canSave) return;
        serverErr = '';
        testErr = '';
        testResult = null;
        confirmDelete = false;
        action = 'save';
        const res = await saveWebhook(url);
        action = null;
        if (res.ok) {
            url = '';
            if (res.secret) {
                secret = res.secret;
                copied = false;
            }
        } else {
            serverErr = resolveErr(res.err);
        }
    }

    async function copySecret() {
        if (!secret) return;
        try {
            await navigator.clipboard.writeText(secret);
        } catch {
            return;
        }
        copied = true;
        clearTimeout(copiedTimer);
        copiedTimer = setTimeout(() => copied = false, COPIED_MS);
    }

    async function runTest() {
        if (!online || !webhook.configured || webhook.testing) return;
        testErr = '';
        testResult = null;
        const res = await testWebhook();
        if (res.ok) {
            testResult = formatWebhookTest(res.data);
        } else {
            testErr = resolveErr(res.err);
        }
    }

    async function rotate() {
        if (!online || !webhook.configured || webhook.busy) return;
        serverErr = '';
        confirmDelete = false;
        action = 'rotate';
        const res = await rotateWebhook();
        action = null;
        if (res.ok) {
            secret = res.secret;
            copied = false;
        } else {
            serverErr = resolveErr(res.err);
        }
    }

    async function remove() {
        if (!online || webhook.busy) return;
        serverErr = '';
        action = 'delete';
        const res = await deleteWebhook();
        action = null;
        if (res.ok) {
            secret = '';
            confirmDelete = false;
            testResult = null;
            testErr = '';
            onback();
        } else {
            serverErr = resolveErr(res.err);
        }
    }
</script>

<Popup isShow={isShow}
       isShowBack={true}
       is_swipe_content={false}
       onback={onback}
       onclose={onclose}
       title={$_('WH_TITLE')}
       subtitle={$_('WH_SUBTITLE')}>
    {#snippet content()}
        <div class="max-h-[75vh] overflow-y-auto px-1 pb-2">
            <div class="flex flex-col gap-3">
            {#if webhook.configured && webhook.urlMaskedOrHost}
                <div class="flex flex-col gap-0.5 p-2.5 rounded-lg border border-fort-300 bg-fort-200/50">
                    <span class="text-xs-3 leading-xs-3 text-fort-400 font-light">{$_('WH_URL_CURRENT')}</span>
                    <span class="num text-sm leading-sm text-white truncate">{webhook.urlMaskedOrHost}</span>
                </div>
            {/if}

            <div class="flex flex-col gap-1.5">
                <label for="wh_url" class="text-sm leading-sm text-fort-400 font-light">{$_('WH_URL_LABEL')}</label>
                <input id="wh_url"
                       class="num w-full h-11 px-2.5 rounded-lg bg-fort-200 border text-sm-3 text-white outline-none placeholder:text-fort-400
                              {hasUrlErr ? 'border-error-250' : 'border-fort-300 focus:border-cyan-200'}"
                       type="url"
                       inputmode="url"
                       autocomplete="off"
                       autocapitalize="off"
                       spellcheck="false"
                       placeholder={$_('WH_URL_PLACEHOLDER')}
                       aria-describedby="wh_url_note"
                       aria-invalid={hasUrlErr}
                       value={url}
                       oninput={onUrlInput}>
                <span id="wh_url_note"
                      class="min-h-4 text-sm leading-sm font-light {hasUrlErr ? 'text-error-250' : 'text-fort-400'}"
                      role={hasUrlErr ? 'alert' : 'status'}>
                    {urlNote || (webhook.configured ? $_('WH_URL_HINT') : '')}
                </span>
            </div>

            <button type="button"
                    class="w-full h-11 flex items-center justify-center gap-2 rounded-lg text-sm-4
                           {canSave ? 'bg-cyan-400 text-fort-100' : 'bg-fort-300 text-fort-400'}
                           overflow-hidden ripple-container rpl-white"
                    disabled={!canSave}
                    use:addRippleEffect
                    onclick={save}>
                {#if action === 'save'}
                    <Loader/>
                {/if}
                {$_(webhook.configured ? 'WH_SAVE' : 'WH_CONNECT')}
            </button>

            {#if secret}
                <div class="flex flex-col gap-2 p-3 rounded-lg border border-cyan-400/40 bg-cyan-400/10">
                    <span class="text-sm leading-sm text-cyan-200 font-light">{$_('WH_SECRET_LABEL')}</span>
                    <div class="num text-sm-3 leading-sm-4 text-white font-bold select-all break-all">{secret}</div>
                    <span class="text-xs-3 leading-sm text-fort-500 font-light">{$_('WH_SECRET_WARN')}</span>
                    <button type="button"
                            class="h-9 rounded-lg border border-cyan-400/40 text-sm text-white font-light overflow-hidden ripple-container rpl-white"
                            use:addRippleEffect
                            onclick={copySecret}>
                        {$_(copied ? 'COPIED' : 'COPY')}
                    </button>
                </div>
            {/if}

            {#if webhook.configured}
                <div class="flex flex-col gap-1.5 pt-1 border-t border-fort-300">
                    <button type="button"
                            class="{BTN_SEC} flex items-center justify-center gap-2
                                   {online && !webhook.testing && !webhook.busy ? 'text-white' : 'text-fort-400'}
                                   overflow-hidden ripple-container rpl-white"
                            disabled={!online || webhook.testing || webhook.busy}
                            use:addRippleEffect
                            onclick={runTest}>
                        {#if webhook.testing}
                            <Loader/>
                        {/if}
                        {$_('WH_SEND_TEST')}
                    </button>

                    {#if testResult}
                        <span class="num text-sm leading-sm font-light {testResult.ok ? 'text-cyan-200' : 'text-error-250'}" role="status">
                            {$_(testResult.key, {values: testResult.values})}
                        </span>
                    {:else if testErr}
                        <span class="text-sm leading-sm text-error-250 font-light" role="alert">{testErr}</span>
                    {/if}
                </div>

                <button type="button"
                        class="{BTN_SEC} flex items-center justify-center gap-2 {online && !webhook.busy ? 'text-white' : 'text-fort-400'} overflow-hidden ripple-container rpl-white"
                        disabled={!online || webhook.busy}
                        use:addRippleEffect
                        onclick={rotate}>
                    {#if action === 'rotate'}
                        <Loader/>
                    {/if}
                    {$_('WH_ROTATE')}
                </button>

                {#if confirmDelete}
                    <div class="flex flex-col gap-2 p-3 rounded-lg border border-error-250/50 bg-error-250/10">
                        <span class="text-sm leading-sm text-white font-light">{$_('WH_DELETE_CONFIRM')}</span>
                        <div class="grid grid-cols-2 gap-2">
                            <button type="button"
                                    class="h-10 rounded-lg border border-fort-300 text-sm text-white font-light overflow-hidden ripple-container rpl-white"
                                    use:addRippleEffect
                                    onclick={() => confirmDelete = false}>
                                {$_('CANCEL')}
                            </button>
                            <button type="button"
                                    class="h-10 flex items-center justify-center gap-1.5 rounded-lg border border-error-250 text-sm text-error-250 font-light disabled:opacity-40"
                                    disabled={!online || webhook.busy}
                                    onclick={remove}>
                                {#if action === 'delete'}
                                    <Loader/>
                                {/if}
                                {$_('WH_DELETE_YES')}
                            </button>
                        </div>
                    </div>
                {:else}
                    <button type="button"
                            class="{BTN_SEC} {online && !webhook.busy ? 'text-error-250 border-error-250/40' : 'text-fort-400'}
                                   overflow-hidden ripple-container rpl-white"
                            disabled={!online || webhook.busy}
                            use:addRippleEffect
                            onclick={() => confirmDelete = true}>
                        {$_('WH_DELETE')}
                    </button>
                {/if}
            {/if}
            </div>
        </div>
    {/snippet}
</Popup>
