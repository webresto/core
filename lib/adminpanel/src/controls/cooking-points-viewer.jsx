import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAdminTranslation } from '../i18n/admin-messages';
import { requireAdminApi } from '../lib/admin-api';

const { Button } = window.UIComponents || {};
const Lucide = window.LucideReact || {};
const Noop = () => null;
const IconUp = Lucide.ArrowUp || Noop;
const IconDown = Lucide.ArrowDown || Noop;
const IconRemove = Lucide.X || Noop;
const IconPlus = Lucide.Plus || Noop;

function getAdminPrefix() {
  if (typeof window !== 'undefined' && typeof window.routePrefix === 'string' && window.routePrefix.trim()) {
    return window.routePrefix.replace(/\/$/, '');
  }
  const parts = (window.location.pathname || '').split('/');
  return '/' + (parts[1] || 'admin');
}

function normalizeIds(value) {
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'object' && item ? item.id : item)).filter(Boolean).map(String);
  }
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return normalizeIds(parsed);
    } catch {
      return [value.trim()];
    }
  }
  return [];
}

function CookingPointsViewer({ initialValue, onChange, disabled }) {
  const t = useAdminTranslation();
  const [ids, setIds] = useState(() => normalizeIds(initialValue));
  const [places, setPlaces] = useState([]);
  const [serverEditable, setServerEditable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState('');

  useEffect(() => {
    setIds(normalizeIds(initialValue));
  }, [initialValue]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await requireAdminApi().get(`${getAdminPrefix()}/core/order/cooking-points`);
        if (!active) return;
        setPlaces(Array.isArray(res.data?.places) ? res.data.places : []);
        setServerEditable(Boolean(res.data?.editable));
      } catch (err) {
        if (!active) return;
        setError(err?.message || String(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const canEdit = serverEditable && !disabled;

  const placesById = useMemo(() => {
    const map = new Map();
    for (const p of places) map.set(String(p.id), p);
    return map;
  }, [places]);

  const availableToAdd = useMemo(() => {
    const chosen = new Set(ids);
    return places.filter((p) => !chosen.has(String(p.id)));
  }, [places, ids]);

  const commit = useCallback((nextIds) => {
    setIds(nextIds);
    if (typeof onChange === 'function') {
      onChange({ json: nextIds });
    }
  }, [onChange]);

  const move = useCallback((index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    commit(next);
  }, [ids, commit]);

  const remove = useCallback((id) => {
    commit(ids.filter((item) => item !== id));
  }, [ids, commit]);

  const add = useCallback(() => {
    if (!picked || ids.includes(picked)) return;
    commit([...ids, picked]);
    setPicked('');
  }, [picked, ids, commit]);

  if (!t) return null;

  return (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: 12,
        background: 'var(--card)',
        color: 'var(--foreground)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      }}
    >
      {loading ? (
        <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{t('Loading...')}</div>
      ) : error ? (
        <div style={{ fontSize: 13, color: 'var(--destructive)' }}>{error}</div>
      ) : ids.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{t('No kitchen assigned')}</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ids.map((id, index) => {
            const place = placesById.get(id);
            const title = place ? place.title : id;
            const address = place?.address || '';
            const isPrimary = index === 0;
            return (
              <div
                key={id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: 'var(--background)',
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
                    {isPrimary && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          padding: '1px 8px',
                          borderRadius: 999,
                          background: 'var(--muted)',
                          color: 'var(--foreground)',
                        }}
                      >
                        {t('Primary kitchen')}
                      </span>
                    )}
                    {place && !place.enable && (
                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 500,
                          padding: '1px 8px',
                          borderRadius: 999,
                          border: '1px solid var(--destructive)',
                          color: 'var(--destructive)',
                        }}
                      >
                        {t('Disabled')}
                      </span>
                    )}
                    {!place && (
                      <span style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                        ({t('not found')})
                      </span>
                    )}
                  </div>
                  {address && address !== title && (
                    <div style={{ marginTop: 2, fontSize: 12, color: 'var(--muted-foreground)' }}>
                      {address}
                    </div>
                  )}
                </div>

                {canEdit && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      style={{ width: 28, height: 28 }}
                      disabled={index === 0}
                      title={t('Up')}
                      aria-label={t('Up')}
                      onClick={() => move(index, -1)}
                    >
                      <IconUp size={14} style={{ width: 14, height: 14 }} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      style={{ width: 28, height: 28 }}
                      disabled={index === ids.length - 1}
                      title={t('Down')}
                      aria-label={t('Down')}
                      onClick={() => move(index, 1)}
                    >
                      <IconDown size={14} style={{ width: 14, height: 14 }} />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      style={{ width: 28, height: 28 }}
                      title={t('Remove')}
                      aria-label={t('Remove')}
                      onClick={() => remove(id)}
                    >
                      <IconRemove size={14} style={{ width: 14, height: 14 }} />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canEdit && !loading && availableToAdd.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <select
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            style={{
              height: 34,
              flex: '1 1 220px',
              minWidth: 0,
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--background)',
              color: 'var(--foreground)',
              padding: '0 10px',
              fontSize: 13,
            }}
          >
            <option value="">{t('Select point')}</option>
            {availableToAdd.map((place) => (
              <option key={place.id} value={place.id}>
                {place.title}{place.address ? ` — ${place.address}` : ''}{!place.enable ? ` (${t('Disabled')})` : ''}
              </option>
            ))}
          </select>
          <Button type="button" size="sm" variant="outline" disabled={!picked} onClick={add} style={{ gap: 6 }}>
            <IconPlus size={14} style={{ width: 14, height: 14 }} />
            {t('Add')}
          </Button>
        </div>
      )}
    </div>
  );
}

export default CookingPointsViewer;
