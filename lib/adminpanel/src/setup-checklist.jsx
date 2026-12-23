import React, { useState, useEffect, useCallback } from 'react';
import { I18nProvider, useTranslation } from './i18n/I18nContext';
import { requireAdminApi } from './lib/admin-api';

const {
  Button, Switch, Skeleton,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  TooltipProvider,
} = window.UIComponents || {};

const Lucide = window.LucideReact || {};
const Noop = () => null;
const IconDone = Lucide.CheckCircle2 || Lucide.CircleCheckBig || Lucide.Check || Noop;
const IconTodoReq = Lucide.XCircle || Lucide.CircleX || Lucide.AlertCircle || Noop;
const IconTodoRec = Lucide.AlertTriangle || Lucide.TriangleAlert || Lucide.AlertCircle || Noop;
const IconTodoOpt = Lucide.Circle || Noop;
const IconError = Lucide.AlertTriangle || Lucide.TriangleAlert || Noop;
const IconProgress = Lucide.Loader || Lucide.LoaderCircle || Lucide.Clock || Noop;
const IconKebab = Lucide.MoreVertical || Lucide.MoreHorizontal || Noop;
const IconChevron = Lucide.ChevronDown || Noop;
const IconRefresh = Lucide.RefreshCw || Lucide.RotateCw || Noop;
const IconArrow = Lucide.ArrowRight || Lucide.ExternalLink || Noop;
const IconHide = Lucide.EyeOff || Noop;
const IconRestore = Lucide.RotateCcw || Lucide.Undo2 || Noop;
const IconSkipped = Lucide.MinusCircle || Lucide.CircleSlash || Lucide.Circle || Noop;

// ──────────────────────────────────────────────────────────────────────────────
// Helpers & Styles
//
// Adminizer's Tailwind build does not scan core's admin modules, so layout,
// spacing, borders, and colours must use inline styles with theme CSS variables
// rather than Tailwind utilities that may be absent from the host stylesheet.
// ──────────────────────────────────────────────────────────────────────────────

const AMBER = '#d97706';

function useNarrow(breakpoint = 640) {
  const getMatch = () => (typeof window !== 'undefined' ? window.innerWidth < breakpoint : false);
  const [narrow, setNarrow] = useState(getMatch);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mql = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const onChange = () => setNarrow(mql.matches);
    onChange();
    if (mql.addEventListener) mql.addEventListener('change', onChange);
    else mql.addListener(onChange);
    return () => {
      if (mql.removeEventListener) mql.removeEventListener('change', onChange);
      else mql.removeListener(onChange);
    };
  }, [breakpoint]);
  return narrow;
}

function getBaseAdminPath() {
  if (typeof window !== 'undefined' && typeof window.routePrefix === 'string' && window.routePrefix.trim()) {
    return window.routePrefix.replace(/\/$/, '');
  }
  const parts = (window.location.pathname || '').split('/');
  return '/' + (parts[1] || 'admin');
}

async function apiRequest(path, options = {}) {
  const adminApi = requireAdminApi();
  const method = (options.method || 'GET').toLowerCase();
  const url = `${getBaseAdminPath()}${path}`;
  const config = { headers: { 'Content-Type': 'application/json', ...(options.headers || {}) } };
  const response = ['get', 'delete'].includes(method)
    ? await adminApi[method](url, config)
    : await adminApi[method](url, options.data, config);
  return response.data;
}

/** Build an absolute href for a checkup target (internal path → routePrefix-relative). */
function resolveHref(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${getBaseAdminPath()}${url.startsWith('/') ? '' : '/'}${url}`;
}

// Status → icon + semantic colour. "done" uses theme primary; blockers use
// destructive; recommended-todo uses amber; optional/skipped stay muted.
const STATUS_META = {
  done: { Icon: IconDone, color: 'var(--primary)' },
  in_progress: { Icon: IconProgress, color: AMBER },
  error: { Icon: IconError, color: 'var(--destructive)' },
  skipped: { Icon: IconSkipped, color: 'var(--muted-foreground)' },
};

function statusMeta(item) {
  if (STATUS_META[item.status]) return STATUS_META[item.status];
  if (item.severity === 'required') return { Icon: IconTodoReq, color: 'var(--destructive)' };
  if (item.severity === 'recommended') return { Icon: IconTodoRec, color: AMBER };
  return { Icon: IconTodoOpt, color: 'var(--muted-foreground)' };
}

const SEVERITY_PILL = {
  required: {
    color: 'var(--destructive)',
    borderColor: 'color-mix(in srgb, var(--destructive) 45%, transparent)',
  },
  recommended: {
    color: AMBER,
    borderColor: 'rgba(217, 119, 6, 0.45)',
  },
  optional: {
    color: 'var(--muted-foreground)',
    borderColor: 'var(--border)',
  },
};

const cardStyle = {
  border: '1px solid var(--border)',
  borderRadius: 12,
  background: 'var(--card)',
  color: 'var(--card-foreground, var(--foreground))',
  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
};

// ──────────────────────────────────────────────────────────────────────────────
// Presentational pieces
// ──────────────────────────────────────────────────────────────────────────────

function ProgressBar({ percent, height = 8, style }) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div
      style={{
        height,
        width: '100%',
        overflow: 'hidden',
        borderRadius: 999,
        background: 'var(--muted)',
        ...style,
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${pct}%`,
          borderRadius: 999,
          background: 'var(--primary)',
          transition: 'width 200ms ease',
        }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}

function CountChip({ label, done, total }) {
  if (!total) return null;
  const complete = done >= total;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted-foreground)' }}>
      <span
        style={{
          display: 'inline-block',
          width: 8,
          height: 8,
          borderRadius: '50%',
          flexShrink: 0,
          background: complete ? 'var(--primary)' : AMBER,
        }}
      />
      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 500, color: 'var(--foreground)' }}>
        {done}/{total}
      </span>
      <span>{label}</span>
    </span>
  );
}

function Pill({ children, style }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 999,
        border: '1px solid var(--border)',
        padding: '2px 9px',
        fontSize: 11,
        fontWeight: 500,
        lineHeight: 1.4,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </span>
  );
}

// Link that reliably navigates to the target admin page (plain anchor → full navigation;
// settings-manager reads the #KEY hash on mount to select/scroll to the setting).
function GoToSetupLink({ target, label }) {
  const [hovered, setHovered] = useState(false);
  const href = resolveHref(target.url);
  if (!href) return null;
  return (
    <a
      href={href}
      target={target.openInNewTab ? '_blank' : undefined}
      rel={target.openInNewTab ? 'noreferrer' : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'inline-flex',
        height: 32,
        flexShrink: 0,
        alignItems: 'center',
        gap: 6,
        borderRadius: 6,
        border: '1px solid var(--border)',
        padding: '0 12px',
        fontSize: 12,
        fontWeight: 500,
        color: 'var(--foreground)',
        background: hovered ? 'var(--muted)' : 'transparent',
        textDecoration: 'none',
        whiteSpace: 'nowrap',
        transition: 'background-color 120ms ease',
      }}
    >
      <span>{label}</span>
      <IconArrow size={14} style={{ width: 14, height: 14, flexShrink: 0 }} />
    </a>
  );
}

function CheckupRow({ item, t, onDismiss, onRestore, busy, isNarrow, isFirst }) {
  const { Icon, color } = statusMeta(item);
  const isSkipped = item.dismissed || item.status === 'skipped';
  const severityStyle = SEVERITY_PILL[item.severity] || SEVERITY_PILL.optional;
  const severityLabel = t(
    item.severity === 'required' ? 'Required' : item.severity === 'recommended' ? 'Recommended' : 'Optional'
  );

  const primaryAction = item.target && !isSkipped ? (
    <GoToSetupLink target={item.target} label={item.target.label || t('Go to setup')} />
  ) : isSkipped ? (
    <Button
      size="sm"
      variant="ghost"
      style={{ height: 32, gap: 6, fontSize: 12 }}
      disabled={busy}
      onClick={() => onRestore(item.key)}
    >
      <IconRestore size={14} style={{ width: 14, height: 14 }} />
      {t('Restore')}
    </Button>
  ) : null;

  const menuButton = item.dismissible && !isSkipped && DropdownMenu ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          style={{ width: 32, height: 32, flexShrink: 0 }}
          disabled={busy}
          aria-label={t('Hide')}
        >
          <IconKebab size={16} style={{ width: 16, height: 16 }} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onDismiss(item.key)}>
          <IconHide size={15} style={{ width: 15, height: 15, marginRight: 8 }} />
          {t('Hide')}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDismiss(item.key, 7)}>
          {t('Snooze for 7 days')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: isNarrow ? 'column' : 'row',
        alignItems: isNarrow ? 'stretch' : 'flex-start',
        gap: isNarrow ? 12 : 16,
        padding: '16px 0',
        borderTop: isFirst ? 'none' : '1px solid var(--border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: 'flex',
            width: 34,
            height: 34,
            flexShrink: 0,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
            background: 'var(--muted)',
            color,
            marginTop: 1,
          }}
        >
          <Icon
            size={18}
            style={{ width: 18, height: 18 }}
            className={item.status === 'in_progress' ? 'animate-pulse' : undefined}
          />
        </div>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 8px' }}>
            <span
              style={{
                fontSize: 14,
                fontWeight: 600,
                lineHeight: 1.4,
                color: isSkipped ? 'var(--muted-foreground)' : 'var(--foreground)',
                textDecoration: isSkipped ? 'line-through' : 'none',
              }}
            >
              {item.title}
            </span>
            <Pill style={severityStyle}>{severityLabel}</Pill>
            {item.progress && item.progress.total > 0 && (
              <span style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--muted-foreground)' }}>
                {t('{done} of {total}', { done: item.progress.done, total: item.progress.total })}
              </span>
            )}
            {item.status === 'error' && (
              <span style={{ fontSize: 12, color: 'var(--destructive)' }}>{t('Could not check')}</span>
            )}
          </div>
          {item.description && (
            <p
              style={{
                margin: '6px 0 0',
                maxWidth: 640,
                fontSize: 13,
                lineHeight: 1.5,
                color: 'var(--muted-foreground)',
              }}
            >
              {item.description}
            </p>
          )}
          {item.detail && (
            <p
              style={{
                margin: '6px 0 0',
                fontSize: 12,
                lineHeight: 1.4,
                color: 'var(--muted-foreground)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={item.detail}
            >
              {item.detail}
            </p>
          )}
        </div>

        {isNarrow && menuButton}
      </div>

      {isNarrow ? (
        primaryAction && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 48 }}>
            {primaryAction}
          </div>
        )
      ) : (
        (primaryAction || menuButton) && (
          <div style={{ display: 'flex', flexShrink: 0, alignItems: 'center', gap: 6 }}>
            {primaryAction}
            {menuButton}
          </div>
        )
      )}
    </div>
  );
}

function GroupCard({ group, t, showHidden, onDismiss, onRestore, busy, isNarrow }) {
  const [open, setOpen] = useState(!group.ready);
  const [hovered, setHovered] = useState(false);
  const items = showHidden ? group.items : group.items.filter((i) => !(i.dismissed || i.status === 'skipped'));
  if (items.length === 0) return null;

  const padX = isNarrow ? 16 : 20;

  return (
    <div style={{ ...cardStyle, overflow: 'hidden' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex',
          width: '100%',
          alignItems: 'center',
          gap: 14,
          padding: `${isNarrow ? 14 : 16}px ${padX}px`,
          textAlign: 'left',
          border: 'none',
          background: hovered ? 'color-mix(in srgb, var(--muted) 45%, transparent)' : 'transparent',
          color: 'inherit',
          cursor: 'pointer',
          transition: 'background-color 120ms ease',
        }}
      >
        <span
          style={{
            display: 'flex',
            width: 34,
            height: 34,
            flexShrink: 0,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '50%',
            background: 'var(--muted)',
            color: 'var(--muted-foreground)',
          }}
        >
          <IconChevron
            size={16}
            style={{
              width: 16,
              height: 16,
              transform: open ? 'rotate(0deg)' : 'rotate(-90deg)',
              transition: 'transform 150ms ease',
            }}
          />
        </span>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35, color: 'var(--foreground)' }}>
              {group.title}
            </span>
            {group.ready && (
              <IconDone size={16} style={{ width: 16, height: 16, flexShrink: 0, color: 'var(--primary)' }} />
            )}
          </div>
          {group.description && (
            <p style={{ margin: '3px 0 0', fontSize: 13, lineHeight: 1.45, color: 'var(--muted-foreground)' }}>
              {group.description}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          {!isNarrow && (
            <div style={{ width: 112 }}>
              <ProgressBar percent={group.progressPercent} height={7} />
            </div>
          )}
          <span
            style={{
              minWidth: 36,
              textAlign: 'right',
              fontSize: 12,
              fontWeight: 500,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--muted-foreground)',
            }}
          >
            {group.progressPercent}%
          </span>
        </div>
      </button>

      {open && (
        <div style={{ borderTop: '1px solid var(--border)', padding: `0 ${padX}px` }}>
          {items.map((item, idx) => (
            <CheckupRow
              key={item.key}
              item={item}
              t={t}
              onDismiss={onDismiss}
              onRestore={onRestore}
              busy={busy}
              isNarrow={isNarrow}
              isFirst={idx === 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// Content
// ──────────────────────────────────────────────────────────────────────────────

function SetupChecklistContent() {
  const { t } = useTranslation();
  const isNarrow = useNarrow(640);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showHidden, setShowHidden] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchStatus = useCallback(async () => {
    setError(null);
    try {
      const data = await apiRequest('/core/setup-checklist/status');
      setStatus(data);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    // Re-check live whenever the operator comes back to the checklist (after filling a
    // setting in another tab/page). `visibilitychange` is more reliable than `focus`
    // across tab switches and SPA returns; `pageshow` covers bfcache restores.
    const refetch = () => fetchStatus();
    const onVisible = () => { if (document.visibilityState === 'visible') fetchStatus(); };
    window.addEventListener('focus', refetch);
    window.addEventListener('pageshow', refetch);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', refetch);
      window.removeEventListener('pageshow', refetch);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchStatus]);

  const onDismiss = useCallback(async (key, snoozeDays) => {
    setBusy(true);
    try {
      await apiRequest('/core/setup-checklist/dismiss', { method: 'POST', data: { key, snoozeDays } });
      await fetchStatus();
      window.sonner?.toast?.success?.(t('Hidden'));
    } catch (e) {
      window.sonner?.toast?.error?.(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }, [fetchStatus, t]);

  const onRestore = useCallback(async (key) => {
    setBusy(true);
    try {
      await apiRequest('/core/setup-checklist/restore', { method: 'POST', data: { key } });
      await fetchStatus();
    } catch (e) {
      window.sonner?.toast?.error?.(e?.message || String(e));
    } finally {
      setBusy(false);
    }
  }, [fetchStatus]);

  const requiredLeft = status ? status.counts.required.total - status.counts.required.done : 0;

  return (
    <div
      style={{
        margin: '0 auto',
        width: '100%',
        maxWidth: 960,
        paddingBottom: 40,
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        color: 'var(--foreground)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div
          style={{
            display: 'flex',
            flexDirection: isNarrow ? 'column' : 'row',
            alignItems: isNarrow ? 'flex-start' : 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ maxWidth: 640 }}>
            <h1 style={{ margin: 0, fontSize: isNarrow ? 22 : 26, fontWeight: 600, lineHeight: 1.25, letterSpacing: '-0.01em' }}>
              {t('Finish the setup')}
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 14, lineHeight: 1.5, color: 'var(--muted-foreground)' }}>
              {t('Complete these steps to get your store ready.')}
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            style={{ gap: 8, flexShrink: 0 }}
            onClick={fetchStatus}
            disabled={loading || busy}
          >
            <IconRefresh size={15} style={{ width: 15, height: 15 }} className={loading ? 'animate-spin' : undefined} />
            {t('Refresh')}
          </Button>
        </div>

        {status && (
          <div
            style={{
              ...cardStyle,
              padding: isNarrow ? 16 : 22,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: isNarrow ? 'column' : 'row',
                alignItems: isNarrow ? 'flex-start' : 'flex-end',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 500, color: 'var(--muted-foreground)' }}>
                  {t('Setup progress')}
                </p>
                <p
                  style={{
                    margin: '4px 0 0',
                    fontSize: 30,
                    fontWeight: 600,
                    lineHeight: 1.15,
                    fontVariantNumeric: 'tabular-nums',
                    color: 'var(--foreground)',
                  }}
                >
                  {status.progressPercent}%
                </p>
              </div>
              {status.overallReady ? (
                <Pill
                  style={{
                    padding: '4px 12px',
                    fontSize: 12,
                    borderColor: 'transparent',
                    background: 'var(--primary)',
                    color: 'var(--primary-foreground)',
                  }}
                >
                  {t('Ready to go')}
                </Pill>
              ) : (
                <Pill
                  style={{
                    padding: '4px 12px',
                    fontSize: 12,
                    ...SEVERITY_PILL.required,
                  }}
                >
                  {t('{count} required steps left', { count: requiredLeft })}
                </Pill>
              )}
            </div>

            <ProgressBar percent={status.progressPercent} height={10} />

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '10px 24px',
                borderTop: '1px solid var(--border)',
                paddingTop: 14,
              }}
            >
              <CountChip label={t('Required')} done={status.counts.required.done} total={status.counts.required.total} />
              <CountChip label={t('Recommended')} done={status.counts.recommended.done} total={status.counts.recommended.total} />
              <CountChip label={t('Optional')} done={status.counts.optional.done} total={status.counts.optional.total} />
              <label
                style={{
                  marginLeft: 'auto',
                  display: 'inline-flex',
                  cursor: 'pointer',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 13,
                  color: 'var(--muted-foreground)',
                }}
              >
                {Switch && <Switch checked={showHidden} onCheckedChange={setShowHidden} />}
                <span>{t('Show hidden')}</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      {loading && !status && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} style={{ height: 76, width: '100%', borderRadius: 12 }} />
          ))}
        </div>
      )}

      {error && (
        <div style={{ ...cardStyle, padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'var(--destructive)' }}>
            {t('Failed to load the checklist')}: {error}
          </span>
          <Button size="sm" variant="outline" onClick={fetchStatus}>
            {t('Try again')}
          </Button>
        </div>
      )}

      {status && status.groups.length === 0 && !error && (
        <div style={{ ...cardStyle, padding: 32, textAlign: 'center', fontSize: 14, color: 'var(--muted-foreground)' }}>
          {t('No checkups yet')}
        </div>
      )}

      {status && status.groups.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {status.groups.map((group) => (
            <GroupCard
              key={group.key}
              group={group}
              t={t}
              showHidden={showHidden}
              onDismiss={onDismiss}
              onRestore={onRestore}
              busy={busy}
              isNarrow={isNarrow}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function SetupChecklist(props) {
  let pageProps = props || {};
  try {
    const usePage = window.InertiajsReact?.usePage;
    if (typeof usePage === 'function') {
      const fromPage = usePage()?.props || {};
      pageProps = { locale: props?.locale ?? fromPage.locale, messages: props?.messages ?? fromPage.messages };
    }
  } catch (_e) { /* usePage unavailable — fall back to props */ }

  const Wrapper = TooltipProvider || React.Fragment;
  return (
    <I18nProvider initialLocale={pageProps.locale || 'en'} messages={pageProps.messages || null}>
      <Wrapper>
        <SetupChecklistContent />
      </Wrapper>
    </I18nProvider>
  );
}
