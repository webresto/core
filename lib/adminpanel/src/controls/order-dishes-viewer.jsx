import React, { useEffect, useState } from 'react';
import { useAdminTranslation } from '../i18n/admin-messages';
import { requireAdminApi } from '../lib/admin-api';

function getAdminPrefix() {
  if (typeof window !== 'undefined' && typeof window.routePrefix === 'string' && window.routePrefix.trim()) {
    return window.routePrefix.replace(/\/$/, '');
  }
  const parts = (window.location.pathname || '').split('/');
  return '/' + (parts[1] || 'admin');
}

function extractOrderIdFromLocation() {
  if (typeof window === 'undefined') return '';
  const match = (window.location.pathname || '').match(/\/model\/[^/]+\/(?:edit|view)\/([^/?#]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
}

function formatMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

function OrderDishesViewer() {
  const t = useAdminTranslation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const orderId = extractOrderIdFromLocation();
    if (!orderId) {
      setLoading(false);
      return undefined;
    }

    (async () => {
      try {
        const res = await requireAdminApi().get(`${getAdminPrefix()}/core/order/dishes`, {
          params: { orderId },
        });
        if (!active) return;
        setItems(Array.isArray(res.data?.items) ? res.data.items : []);
      } catch (err) {
        if (!active) return;
        setError(err?.message || String(err));
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, []);

  if (!t) return null;

  const prefix = getAdminPrefix();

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
        gap: 8,
      }}
    >
      {loading ? (
        <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{t('Loading...')}</div>
      ) : error ? (
        <div style={{ fontSize: 13, color: 'var(--destructive)' }}>{error}</div>
      ) : items.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>{t('No dishes in order')}</div>
      ) : (
        items.map((item, idx) => (
          <div
            key={item.id ?? idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 12,
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              background: 'var(--background)',
            }}
          >
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                {item.dishId ? (
                  <a
                    href={`${prefix}/model/dish/edit/${encodeURIComponent(item.dishId)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: 14, fontWeight: 600, color: 'var(--foreground)', textDecoration: 'underline' }}
                  >
                    {item.name}
                  </a>
                ) : (
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{item.name}</span>
                )}
                <span style={{ fontSize: 13, color: 'var(--muted-foreground)', fontVariantNumeric: 'tabular-nums' }}>
                  × {item.amount}
                </span>
                {item.totalWeight > 0 && (
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                    ({item.totalWeight} {t('g')})
                  </span>
                )}
                {item.cookingPointTitle && (
                  <span
                    style={{
                      fontSize: 11,
                      padding: '1px 7px',
                      borderRadius: 999,
                      background: 'var(--muted)',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    {item.cookingPointTitle}
                  </span>
                )}
              </div>

              {Array.isArray(item.modifiers) && item.modifiers.length > 0 && (
                <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {item.modifiers.map((mod, mIdx) => (
                    <div key={mIdx} style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                      + {mod.name}{mod.amount > 1 ? ` × ${mod.amount}` : ''}{mod.price > 0 ? ` (+${formatMoney(mod.price)})` : ''}
                    </div>
                  ))}
                </div>
              )}

              {item.comment && (
                <div style={{ marginTop: 4, fontSize: 12, color: 'var(--muted-foreground)' }}>
                  {t('Comment')}: {item.comment}
                </div>
              )}

              {item.discountMessage && (
                <div style={{ marginTop: 4, fontSize: 12, color: 'var(--primary)' }}>
                  {item.discountMessage}
                </div>
              )}
            </div>

            <div style={{ textAlign: 'right', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{formatMoney(item.itemTotal)}</div>
              {item.discountTotal > 0 && item.itemTotalBeforeDiscount > item.itemTotal && (
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)', textDecoration: 'line-through' }}>
                  {formatMoney(item.itemTotalBeforeDiscount)}
                </div>
              )}
              {item.amount > 1 && item.itemPrice > 0 && (
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>
                  {formatMoney(item.itemPrice)} / {t('pcs')}
                </div>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default OrderDishesViewer;
