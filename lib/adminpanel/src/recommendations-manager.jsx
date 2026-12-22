import React, { useEffect, useMemo, useState } from 'react';
import { I18nProvider, useTranslation } from './i18n/I18nContext';
import { requireAdminApi, extractApiErrorMessage } from './lib/admin-api';
import { useAsk } from './components/AskDialog';
import { Tabs } from './components/Tabs';

// The page "Recommendations" (controller/recommendations-manager.ts): what the cart suggests to add. Four kinds of
// links, in the order the strip shows them (lib/menu/recommendations.ts): what the dishes of the cart recommend, what
// their sections recommend, the common set, the dishes of the sections linked to theirs. Each tab edits one kind and
// saves it whole; the forms of a dish and of a section do not show these links.

const { Button, Input, Toaster } = window.UIComponents;
const Icons = window.LucideReact;

const styles = {
  page: { display: 'flex', flexDirection: 'column', gap: 16, color: 'var(--foreground)' },
  title: { fontSize: 22, fontWeight: 600, margin: 0 },
  hint: { fontSize: 13, color: 'var(--muted-foreground)', margin: 0 },
  card: { border: '1px solid var(--border)', borderRadius: 10, padding: 16, background: 'var(--background)', display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 },
  columns: { display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' },
  side: { flex: '0 1 300px', minWidth: 240, display: 'flex', flexDirection: 'column', gap: 4 },
  main: { flex: '1 1 420px', minWidth: 0 },
  bar: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' },
  heading: { fontSize: 15, fontWeight: 600, margin: 0 },
  row: { display: 'flex', alignItems: 'center', gap: 8, padding: '6px 4px', borderBottom: '1px solid var(--border)' },
  number: { width: 24, textAlign: 'right', fontSize: 13, color: 'var(--muted-foreground)' },
  name: { flex: 1, minWidth: 0 },
  muted: { fontSize: 12, color: 'var(--muted-foreground)' },
  warning: { fontSize: 11, fontWeight: 600, color: 'var(--destructive)', border: '1px solid var(--destructive)', borderRadius: 999, padding: '1px 8px', whiteSpace: 'nowrap' },
  item: (active) => ({ display: 'flex', justifyContent: 'space-between', gap: 8, width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: 8, border: 'none', cursor: 'pointer', background: active ? 'var(--accent)' : 'transparent', color: 'var(--foreground)', fontSize: 14 }),
  dropdown: { position: 'absolute', zIndex: 30, top: '100%', left: 0, right: 0, marginTop: 4, maxHeight: 280, overflow: 'auto', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 10px 24px rgba(0,0,0,0.18)' },
  option: { display: 'block', width: '100%', textAlign: 'left', padding: '8px 12px', border: 'none', borderTop: '1px solid var(--border)', background: 'var(--card)', color: 'var(--foreground)', cursor: 'pointer', fontSize: 13 },
  chip: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, background: 'var(--muted)', fontSize: 13 },
  select: { height: 36, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)', padding: '0 8px', fontSize: 14, maxWidth: '100%' },
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function RecommendationsManager(props) {
  return (
    <I18nProvider initialLocale={props?.locale} messages={props?.messages}>
      <RecommendationsManagerContent routePrefix={props?.routePrefix} />
    </I18nProvider>
  );
}

/** The search of a dish to add: only what may be recommended (switched on, not deleted), none of `exclude`. */
function DishSearch({ t, dishes, exclude, onPick, placeholder }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const found = useMemo(() => {
    const words = query.trim().toLowerCase();
    return dishes
      .filter((dish) => dish.enable && !dish.isDeleted && !exclude.includes(dish.id))
      .filter((dish) => !words || dish.name.toLowerCase().includes(words) || dish.section.toLowerCase().includes(words))
      .slice(0, 50);
  }, [dishes, exclude, query]);
  const pick = (dish) => { onPick(dish.id); setQuery(''); setOpen(false); };

  return (
    <div style={{ position: 'relative' }}>
      <Input
        value={query}
        placeholder={placeholder || t('Find a dish to add…')}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && (
        <div style={styles.dropdown}>
          {found.length === 0 && <div style={{ ...styles.option, cursor: 'default' }}>{t('No dishes found')}</div>}
          {found.map((dish) => (
            <button key={dish.id} type="button" style={styles.option} onMouseDown={() => pick(dish)}>
              {dish.name}{dish.section && <span style={styles.muted}> · {dish.section}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The dishes of a link: in order with arrows (the common set) or as they are; a dish the cart will not get is marked. */
function DishList({ t, ids, byId, ordered, onChange }) {
  if (!ids.length) return <p style={styles.hint}>{t('No dishes yet')}</p>;
  const move = (index, by) => {
    const next = [...ids];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };
  return (
    <div>
      {ids.map((id, index) => {
        const dish = byId.get(id);
        const problem = !dish ? t('not found') : dish.isDeleted ? t('deleted') : !dish.enable ? t('switched off') : null;
        return (
          <div key={id} style={styles.row} data-dish={id}>
            {ordered && <span style={styles.number}>{index + 1}</span>}
            <span style={styles.name}>
              {dish?.name || id}
              {dish?.section && <span style={styles.muted}> · {dish.section}</span>}
            </span>
            {problem && <span style={styles.warning} title={t('The cart does not offer it')}>{problem}</span>}
            {ordered && (
              <>
                <Button variant="ghost" size="icon" title={t('Up')} aria-label={t('Up')} disabled={index === 0} onClick={() => move(index, -1)}><Icons.ArrowUp /></Button>
                <Button variant="ghost" size="icon" title={t('Down')} aria-label={t('Down')} disabled={index === ids.length - 1} onClick={() => move(index, 1)}><Icons.ArrowDown /></Button>
              </>
            )}
            <Button variant="ghost" size="icon" title={t('Remove')} aria-label={t('Remove')} onClick={() => onChange(ids.filter((other) => other !== id))}><Icons.X /></Button>
          </div>
        );
      })}
    </div>
  );
}

/** Save and undo of the open link. */
function SaveBar({ t, dirty, saving, onSave, onUndo }) {
  return (
    <div style={styles.bar}>
      <Button variant="default" disabled={!dirty || saving} onClick={onSave}>{t('Save')}</Button>
      <Button variant="outline" disabled={!dirty || saving} onClick={onUndo}>{t('Undo changes')}</Button>
    </div>
  );
}

function RecommendationsManagerContent({ routePrefix }) {
  const { t } = useTranslation();
  const [ask, dialog] = useAsk();
  const base = `${routePrefix || '/admin'}/core/recommendations`;
  const toast = (kind, message) => window.sonner?.toast?.[kind]?.(message);

  const [state, setState] = useState(null);
  const [tab, setTab] = useState('cart');
  const [groupId, setGroupId] = useState(null);
  const [dishId, setDishId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    requireAdminApi().get(base)
      .then(({ data }) => setState(data))
      .catch((error) => toast('error', t(extractApiErrorMessage(error) || 'The recommendations are not loaded')));
  }, []);

  const byId = useMemo(() => new Map((state?.dishes || []).map((dish) => [dish.id, dish])), [state]);
  const groupById = useMemo(() => new Map((state?.groups || []).map((group) => [group.id, group])), [state]);

  /** What is stored of the link the tab shows; null - nothing chosen. */
  const stored = useMemo(() => {
    if (!state) return null;
    if (tab === 'cart') return { kind: 'common', dishes: state.common };
    if (tab === 'groups' && groupById.has(groupId)) {
      const group = groupById.get(groupId);
      return { kind: 'group', id: groupId, dishes: group.dishes, groups: group.groups };
    }
    if (tab === 'dishes' && dishId) {
      return { kind: 'dish', id: dishId, dishes: state.links[dishId] || [], groups: state.dishGroups?.[dishId] || [] };
    }
    return null;
  }, [state, tab, groupId, dishId, groupById]);

  useEffect(() => { setDraft(stored); }, [stored]);
  const dirty = Boolean(draft && stored && !same(draft, stored));
  const set = (patch) => setDraft((current) => ({ ...current, ...patch }));

  /** Leaving unsaved changes is asked first. */
  const leave = async (go) => {
    if (dirty && !(await ask({ title: t('Unsaved changes'), text: t('Unsaved changes will be lost. Continue?'), yes: t('Continue'), no: t('Cancel') }))) return;
    go();
  };

  async function save() {
    setSaving(true);
    try {
      setState((await requireAdminApi().post(base, draft)).data);
      toast('success', t('Saved'));
    } catch (error) {
      toast('error', t(extractApiErrorMessage(error) || 'The recommendations are not saved'));
    } finally {
      setSaving(false);
    }
  }

  const addDish = (id) => set({ dishes: [...draft.dishes, id] });
  const tabs = [
    { id: 'cart', label: t('Cart') },
    { id: 'groups', label: t('Sections') },
    { id: 'dishes', label: t('Dishes') },
  ];

  const sectionsTab = () => {
    const group = groupById.get(groupId);
    const others = state.groups.filter((other) => other.id !== groupId && !draft?.groups?.includes(other.id));
    return (
      <div style={styles.columns}>
        <div style={styles.side}>
          {state.groups.map((item) => (
            <button key={item.id} type="button" style={styles.item(item.id === groupId)} onClick={() => leave(() => setGroupId(item.id))}>
              <span>{item.name}</span>
              <span style={styles.muted}>{item.dishes.length + item.groups.length + item.linkedBy.length || ''}</span>
            </button>
          ))}
        </div>
        <div style={styles.main}>
          {!group || !draft ? <p style={styles.hint}>{t('Choose a section')}</p> : (
            <div style={styles.card}>
              <h2 style={styles.heading}>{group.name}</h2>
              <p style={styles.hint}>{t('A cart with a dish of this section is offered these dishes.')}</p>
              <DishSearch t={t} dishes={state.dishes} exclude={draft.dishes} onPick={addDish} />
              <DishList t={t} ids={draft.dishes} byId={byId} onChange={(dishes) => set({ dishes })} />
              <h2 style={{ ...styles.heading, marginTop: 8 }}>{t('Linked sections')}</h2>
              <p style={styles.hint}>{t('The dishes of a linked section come after the common set. The link works both ways: a cart with a dish of the linked section is offered the dishes of this one.')}</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {draft.groups.map((id) => (
                  <span key={id} style={styles.chip}>
                    {groupById.get(id)?.name || id}
                    <button type="button" aria-label={t('Remove')} title={t('Remove')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--muted-foreground)' }} onClick={() => set({ groups: draft.groups.filter((other) => other !== id) })}>✕</button>
                  </span>
                ))}
                {others.length > 0 && (
                  <select style={styles.select} value="" onChange={(event) => event.target.value && set({ groups: [...draft.groups, event.target.value] })}>
                    <option value="">{t('Add a section…')}</option>
                    {others.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
                  </select>
                )}
              </div>
              {group.linkedBy.length > 0 && (
                <p style={styles.hint}>{t('Linked from the other side: {names}', { names: group.linkedBy.map((id) => groupById.get(id)?.name || id).join(', ') })}</p>
              )}
              <SaveBar t={t} dirty={dirty} saving={saving} onSave={save} onUndo={() => setDraft(stored)} />
            </div>
          )}
        </div>
      </div>
    );
  };

  const dishesTab = () => {
    const linkedIds = [...new Set([...Object.keys(state.links || {}), ...Object.keys(state.dishGroups || {})])];
    const linked = linkedIds.map((id) => byId.get(id) || { id, name: id, section: '' }).sort((a, b) => a.name.localeCompare(b.name));
    const dish = dishId && byId.get(dishId);
    const others = state.groups.filter((other) => !draft?.groups?.includes(other.id));
    return (
      <div style={styles.columns}>
        <div style={styles.side}>
          <DishSearch t={t} dishes={state.dishes} exclude={[]} placeholder={t('Find a dish…')} onPick={(id) => leave(() => setDishId(id))} />
          <p style={{ ...styles.muted, margin: '8px 0 0' }}>{linked.length ? t('Dishes with recommendations') : t('No dish has recommendations yet')}</p>
          {linked.map((item) => (
            <button key={item.id} type="button" style={styles.item(item.id === dishId)} onClick={() => leave(() => setDishId(item.id))}>
              <span>{item.name}</span>
              <span style={styles.muted}>{(state.links?.[item.id]?.length || 0) + (state.dishGroups?.[item.id]?.length || 0)}</span>
            </button>
          ))}
        </div>
        <div style={styles.main}>
          {!dishId || !draft ? <p style={styles.hint}>{t('Choose a dish')}</p> : (
            <div style={styles.card}>
              <h2 style={styles.heading}>{dish?.name || dishId}{dish?.section && <span style={styles.muted}> · {dish.section}</span>}</h2>
              <p style={styles.hint}>{t('A cart with this dish is offered these dishes first.')}</p>
              <DishSearch t={t} dishes={state.dishes} exclude={[...draft.dishes, dishId]} onPick={addDish} />
              <DishList t={t} ids={draft.dishes} byId={byId} onChange={(dishes) => set({ dishes })} />
              <h2 style={{ ...styles.heading, marginTop: 8 }}>{t('Linked sections')}</h2>
              <p style={styles.hint}>{t('The dishes of a linked section come right after the dishes recommended for this dish.')}</p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(draft.groups || []).map((id) => (
                  <span key={id} style={styles.chip}>
                    {groupById.get(id)?.name || id}
                    <button type="button" aria-label={t('Remove')} title={t('Remove')} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--muted-foreground)' }} onClick={() => set({ groups: (draft.groups || []).filter((other) => other !== id) })}>✕</button>
                  </span>
                ))}
                {others.length > 0 && (
                  <select style={styles.select} value="" onChange={(event) => event.target.value && set({ groups: [...(draft.groups || []), event.target.value] })}>
                    <option value="">{t('Add a section…')}</option>
                    {others.map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
                  </select>
                )}
              </div>
              <SaveBar t={t} dirty={dirty} saving={saving} onSave={save} onUndo={() => setDraft(stored)} />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={styles.page}>
      <Toaster position="top-center" richColors closeButton />
      {dialog}
      <div>
        <h1 style={styles.title}>{t('Recommendations')}</h1>
        <p style={styles.hint}>{t('"We recommend adding" of the cart: first what the dishes of the cart recommend (dishes, then linked sections), then their sections, then the common set, then the dishes of the linked sections. A dish already in the cart is not offered. Fewer than three found - random dishes of the menu are added.')}</p>
      </div>
      {state === null ? <p style={styles.hint}>{t('Loading…')}</p> : (
        <>
          <Tabs tabs={tabs} activeTab={tab} onTabChange={(next) => leave(() => setTab(next))} />
          {tab === 'cart' && draft && (
            <div style={styles.card}>
              <p style={styles.hint}>{t('Offered to every cart, in this order.')}</p>
              <DishSearch t={t} dishes={state.dishes} exclude={draft.dishes} onPick={addDish} />
              <DishList t={t} ids={draft.dishes} byId={byId} ordered onChange={(dishes) => set({ dishes })} />
              <SaveBar t={t} dirty={dirty} saving={saving} onSave={save} onUndo={() => setDraft(stored)} />
            </div>
          )}
          {tab === 'groups' && sectionsTab()}
          {tab === 'dishes' && dishesTab()}
        </>
      )}
    </div>
  );
}
