declare const mcp: any;

/**
 * Operator-owned AuthMethod fields — the ones the admin page edits. Everything else on the row is
 * declared by the adapter's code at alive() (kind, flow, mode, healthStatus, …) or is a secret
 * (`config`), and is not editable here.
 */
const STRING_FIELDS = ['titleKey', 'hintKey', 'iconUrl', 'buttonColor', 'buttonTextColor'] as const;
const NUMBER_FIELDS = ['sortOrder', 'ttlSec', 'resendAfterSec', 'cost'] as const;
const BOOLEAN_FIELDS = ['enable', 'requirePhoneVerification'] as const;
const LIST_FIELDS = ['purposes', 'countries', 'salesChannels'] as const;

/** A row as the MCP caller sees it: no secrets, plus what decides whether the site shows it. */
function view(row: any) {
    const { config, ...rest } = row;
    const live = Boolean(AuthMethod.getAdapter(row.adapter, row.offer));
    const purposes = Array.isArray(row.purposes) ? row.purposes : [];
    return {
        ...rest,
        hasConfig: Boolean(config && (typeof config === 'string' ? config.length : Object.keys(config).length)),
        live,
        // the same conditions as AuthMethod.getForPurpose('login'), before country/salesChannel filters
        shownForLogin: Boolean(row.enable) && row.healthStatus === 'ready' && live && purposes.includes('login'),
    };
}

/** One row by id, or by adapter (+ offer when the adapter declares several). */
async function findRow({ id, adapter, offer }: { id?: string; adapter?: string; offer?: string }) {
    if (id) {
        const row = await AuthMethod.findOne({ id });
        if (!row) throw new Error(`Auth method ${id} not found`);
        return row;
    }
    if (!adapter) throw new Error('id or adapter is required');

    const where: any = { adapter };
    if (offer) where.offer = offer;
    const rows = await AuthMethod.find(where);
    if (rows.length === 1) return rows[0];
    if (!rows.length) {
        const known = (await AuthMethod.find()).map((r: any) => `${r.adapter}:${r.offer}`);
        throw new Error(`Auth method ${adapter}${offer ? `:${offer}` : ''} not found. Known: ${known.join(', ') || 'none'}`);
    }
    throw new Error(`Adapter ${adapter} has several offers, pass offer: ${rows.map((r: any) => r.offer).join(', ')}`);
}

function stringList(field: string, value: unknown): string[] {
    if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
        throw new Error(`${field} must be an array of strings`);
    }
    return value as string[];
}

export function registerAuthTools() {
    if (process.env.MCP_ENABLED !== 'true' && process.env.MCP_INTERNAL_ENABLED !== 'true') return;

    mcp.registerTool({
        name: 'auth-method-list',
        group: 'auth',
        description:
            'Returns all sign-in methods (AuthMethod rows: telegram, max, sms, the core phone OTP, …) sorted by sortOrder. '
            + 'Secrets (config) are never returned, only hasConfig.\n\n'
            + 'live = a module instance serves the row in this process; '
            + 'shownForLogin = enable && healthStatus=ready && live && purposes has "login" '
            + '(the site may still hide it by countries/salesChannels).',
        mode: 'protected',
        schema: {
            type: 'object',
            properties: {
                adapter: { type: 'string', description: 'Only rows of this adapter.', example: 'telegram' },
            },
        },
        handler: async ({ adapter }: { adapter?: string } = {}) => {
            const rows = await AuthMethod.find(adapter ? { adapter } : {}).sort('sortOrder ASC');
            return rows.map(view);
        },
    });

    mcp.registerTool({
        name: 'auth-method-update',
        group: 'auth',
        description:
            'Updates a sign-in method: the operator fields of the admin page. Pass id, or adapter (+ offer if the adapter has several).\n\n'
            + 'Editable: enable, sortOrder, purposes, countries, salesChannels, titleKey, hintKey, iconUrl, buttonColor, buttonTextColor, '
            + 'requirePhoneVerification, maxPerUser (null = inherit AUTH_MAX_IDENTITIES_PER_ADAPTER), ttlSec, resendAfterSec, cost.\n\n'
            + 'NOT editable: adapter, offer, kind, flow, mode, healthStatus (declared by the module code) and config (secrets; '
            + 'module credentials live in settings, see settings-set). Takes effect without a restart. '
            + 'Returns the row (without config) and warnings when an enabled method still will not be shown.',
        mode: 'protected',
        schema: {
            type: 'object',
            properties: {
                id:                       { type: 'string',  description: 'AuthMethod id.', example: '2f1c…' },
                adapter:                  { type: 'string',  description: 'Adapter slug, used when id is not given.', example: 'telegram' },
                offer:                    { type: 'string',  description: 'Offer, when the adapter has several.', example: 'identity' },
                enable:                   { type: 'boolean', description: 'Show/allow this method.', example: true },
                sortOrder:                { type: 'number',  description: 'Display order.', example: 10 },
                purposes:                 { type: 'array', items: { type: 'string' }, description: 'Replaces the list: login, link, verify:phone, verify:delete_account, …', example: ['login', 'link'] },
                countries:                { type: 'array', items: { type: 'string' }, description: 'ISO alpha-2; empty = all.', example: ['RU'] },
                salesChannels:            { type: 'array', items: { type: 'string' }, description: 'Sales channel slugs; empty = all.', example: [] },
                titleKey:                 { type: 'string',  description: 'Button title.', example: 'Telegram' },
                hintKey:                  { type: 'string',  description: 'Hint under the button.', example: '' },
                iconUrl:                  { type: 'string',  description: 'Button icon URL.', example: '' },
                buttonColor:              { type: 'string',  description: 'Button color.', example: '#2AABEE' },
                buttonTextColor:          { type: 'string',  description: 'Button text color.', example: '#FFFFFF' },
                requirePhoneVerification: { type: 'boolean', description: 'identity only: verify the phone by SMS after this login.', example: false },
                maxPerUser:               { type: 'number',  description: 'Identities of this adapter per user; null = inherit.', example: 1 },
                ttlSec:                   { type: 'number',  description: 'phone_proof: code lifetime.', example: 300 },
                resendAfterSec:           { type: 'number',  description: 'phone_proof: resend delay.', example: 60 },
                cost:                     { type: 'number',  description: 'Relative cost, cheaper methods are tried first.', example: 0 },
            },
        },
        handler: async (args: any = {}) => {
            const row: any = await findRow(args);
            const data: any = {};

            for (const f of BOOLEAN_FIELDS) {
                if (args[f] === undefined) continue;
                if (typeof args[f] !== 'boolean') throw new Error(`${f} must be a boolean`);
                data[f] = args[f];
            }
            for (const f of NUMBER_FIELDS) {
                if (args[f] === undefined) continue;
                if (typeof args[f] !== 'number' || !Number.isFinite(args[f])) throw new Error(`${f} must be a number`);
                data[f] = args[f];
            }
            for (const f of STRING_FIELDS) {
                if (args[f] === undefined) continue;
                if (typeof args[f] !== 'string') throw new Error(`${f} must be a string`);
                data[f] = args[f];
            }
            for (const f of LIST_FIELDS) {
                if (args[f] === undefined) continue;
                data[f] = stringList(f, args[f]);
            }
            if (data.countries) data.countries = data.countries.map((c: string) => c.toUpperCase());
            if (args.maxPerUser !== undefined) {
                if (args.maxPerUser !== null && (typeof args.maxPerUser !== 'number' || !Number.isInteger(args.maxPerUser) || args.maxPerUser < 0)) {
                    throw new Error('maxPerUser must be a non-negative integer or null');
                }
                data.maxPerUser = args.maxPerUser;
            }
            if (!Object.keys(data).length) throw new Error('Nothing to update: pass at least one editable field');

            const updated = await AuthMethod.updateOne({ id: row.id }).set(data);
            const result = view(updated);

            const warnings: string[] = [];
            if (result.enable && !result.shownForLogin) {
                if (result.healthStatus !== 'ready') warnings.push(`healthStatus is ${result.healthStatus}: the module is not set up (see auth-method-healthcheck)`);
                if (!result.live) warnings.push('no live module instance serves this row: the module is not installed or failed to start');
                if (!(Array.isArray(result.purposes) && result.purposes.includes('login'))) warnings.push('purposes has no "login"');
            }
            return { authMethod: result, warnings };
        },
    });

    mcp.registerTool({
        name: 'auth-method-healthcheck',
        group: 'auth',
        description:
            'Asks the live module whether the sign-in method works (credentials, provider reachable) and stores healthStatus '
            + '(ready / needs_setup), like the admin page does after credentials are edited. '
            + 'Pass id, or adapter (+ offer). Use it after settings-set of the module token instead of a restart.',
        mode: 'protected',
        schema: {
            type: 'object',
            properties: {
                id:      { type: 'string', description: 'AuthMethod id.', example: '2f1c…' },
                adapter: { type: 'string', description: 'Adapter slug, used when id is not given.', example: 'max' },
                offer:   { type: 'string', description: 'Offer, when the adapter has several.', example: 'identity' },
            },
        },
        handler: async (args: any = {}) => {
            const row: any = await findRow(args);
            const health = await AuthMethod.runHealthcheck(row.adapter, row.offer);
            const after = await AuthMethod.findOne({ id: row.id });
            return { health, authMethod: view(after) };
        },
    });
}
