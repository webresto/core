import { CatalogMetaRecord, CatalogMetaStyle } from "../../models/CatalogMeta";
import { DishMetaRecord } from "../../models/DishMeta";
import { DishRecord } from "../../models/Dish";
import { GroupRecord } from "../../models/Group";
import { toId } from "../association-id";

export type CatalogFilterKind = "ENUM" | "BOOLEAN" | "RANGE";
export type FilterMatchMode = "OR" | "AND";

export interface GqlCatalogMetaNode {
  id: string;
  parentId: string | null;
  rootCode: string | null;
  type: string;
  code: string | null;
  name: string;
  unit: string | null;
  style: CatalogMetaStyle | null;
  sortOrder: number;
}

export interface GqlDishMetaItem {
  meta: GqlCatalogMetaNode;
  numValue: number | null;
  textValue: string | null;
}

export interface GqlCatalogFilterOption {
  id: string;
  parentId: string | null;
  code: string | null;
  name: string;
  style: CatalogMetaStyle | null;
  count: number;
}

export interface GqlCatalogFilterRange {
  min: number;
  max: number;
}

export interface GqlCatalogFilter {
  id: string;
  code: string;
  name: string;
  kind: CatalogFilterKind;
  matchMode: FilterMatchMode;
  unit: string | null;
  count: number | null;
  options: GqlCatalogFilterOption[] | null;
  range: GqlCatalogFilterRange | null;
}

export interface CatalogFilterInput {
  code: string;
  optionIds?: string[] | null;
  matchMode?: FilterMatchMode | null;
  min?: number | null;
  max?: number | null;
  boolValue?: boolean | null;
}

export interface CatalogSearchResult<T = DishRecord> {
  items: T[];
  total: number;
  filters: GqlCatalogFilter[];
}

export interface MetaIndex {
  nodes: CatalogMetaRecord[];
  byId: Map<string, CatalogMetaRecord>;
  byCode: Map<string, CatalogMetaRecord>;
  childrenByParent: Map<string, CatalogMetaRecord[]>;
  rootCodeOf: (id: string) => string | null;
  descendantsOf: (id: string) => Set<string>;
  toGqlNode: (node: CatalogMetaRecord) => GqlCatalogMetaNode;
}

const byOrder = (a: CatalogMetaRecord, b: CatalogMetaRecord) =>
  (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);

/** Build an in-memory adjacency index from a flat list of `CatalogMeta` nodes (0 extra queries). */
export function buildMetaIndex(nodes: CatalogMetaRecord[]): MetaIndex {
  const byId = new Map<string, CatalogMetaRecord>();
  const byCode = new Map<string, CatalogMetaRecord>();
  const childrenByParent = new Map<string, CatalogMetaRecord[]>();

  for (const node of nodes) {
    byId.set(node.id, node);
    if (node.code && !byCode.has(node.code)) {
      byCode.set(node.code, node);
    }
    const pid = toId(node.parent);
    if (pid) {
      const list = childrenByParent.get(pid);
      if (list) list.push(node);
      else childrenByParent.set(pid, [node]);
    }
  }
  for (const list of childrenByParent.values()) list.sort(byOrder);

  const rootCodeCache = new Map<string, string | null>();
  const rootCodeOf = (id: string): string | null => {
    if (rootCodeCache.has(id)) return rootCodeCache.get(id)!;
    let cur = byId.get(id);
    let steps = 0;
    while (cur && steps < 32) {
      const pid = toId(cur.parent);
      if (!pid || !byId.has(pid)) {
        const code = cur.code ?? null;
        rootCodeCache.set(id, code);
        return code;
      }
      cur = byId.get(pid);
      steps++;
    }
    rootCodeCache.set(id, null);
    return null;
  };

  const descCache = new Map<string, Set<string>>();
  const descendantsOf = (id: string): Set<string> => {
    const cached = descCache.get(id);
    if (cached) return cached;
    const set = new Set<string>([id]);
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const child of childrenByParent.get(cur) ?? []) {
        if (!set.has(child.id)) {
          set.add(child.id);
          stack.push(child.id);
        }
      }
    }
    descCache.set(id, set);
    return set;
  };

  const toGqlNode = (node: CatalogMetaRecord): GqlCatalogMetaNode => ({
    id: node.id,
    parentId: toId(node.parent),
    rootCode: rootCodeOf(node.id),
    type: node.type,
    code: node.code ?? null,
    name: node.title || node.name,
    unit: node.unit ?? null,
    style: node.style ?? null,
    sortOrder: node.sortOrder ?? 0,
  });

  return { nodes, byId, byCode, childrenByParent, rootCodeOf, descendantsOf, toGqlNode };
}

function groupLinksByDish(links: DishMetaRecord[]): Map<string, DishMetaRecord[]> {
  const map = new Map<string, DishMetaRecord[]>();
  for (const link of links) {
    const dishId = toId(link.dish);
    if (!dishId) continue;
    const list = map.get(dishId);
    if (list) list.push(link);
    else map.set(dishId, [link]);
  }
  return map;
}

/** Map a dish's `DishMeta` links into self-contained `DishMetaItem[]` (visible nodes only). */
export function mapDishMetaItems(
  dishId: string,
  linksByDish: Map<string, DishMetaRecord[]>,
  index: MetaIndex,
): GqlDishMetaItem[] {
  const raw = linksByDish.get(dishId) ?? [];
  const items: GqlDishMetaItem[] = [];
  for (const link of raw) {
    const metaId = toId(link.meta);
    if (!metaId) continue;
    const node = index.byId.get(metaId);
    if (!node || node.visible === false) continue;
    items.push({
      meta: index.toGqlNode(node),
      numValue: typeof link.numValue === "number" ? link.numValue : null,
      textValue: typeof link.textValue === "string" ? link.textValue : null,
    });
  }
  return items.sort(
    (a, b) => (a.meta.sortOrder ?? 0) - (b.meta.sortOrder ?? 0) || a.meta.name.localeCompare(b.meta.name),
  );
}

function readNumericValue(
  dish: DishRecord,
  dishLinks: DishMetaRecord[],
  facet: CatalogMetaRecord,
): number | null {
  const sourceField = facet.config?.sourceField;
  if (sourceField) {
    const val = (dish as unknown as Record<string, unknown>)[sourceField];
    return typeof val === "number" && Number.isFinite(val) ? val : null;
  }
  for (const link of dishLinks) {
    if (toId(link.meta) === facet.id && typeof link.numValue === "number" && Number.isFinite(link.numValue)) {
      return link.numValue;
    }
  }
  return null;
}

function dishMatchesFilter(
  dish: DishRecord,
  dishLinks: DishMetaRecord[],
  index: MetaIndex,
  filter: CatalogFilterInput,
): boolean {
  const facet = index.byCode.get(filter.code);
  if (!facet || facet.type !== "facet") return false;

  // ENUM / TREE filter
  if (Array.isArray(filter.optionIds) && filter.optionIds.length > 0) {
    const linkedMetaIds = new Set(dishLinks.map((l) => toId(l.meta)).filter((x): x is string => !!x));
    const mode = (filter.matchMode ?? facet.config?.matchMode ?? "or").toUpperCase();
    if (mode === "AND") {
      return filter.optionIds.every((optId) => {
        const desc = index.descendantsOf(optId);
        for (const id of desc) {
          if (linkedMetaIds.has(id)) return true;
        }
        return false;
      });
    }
    return filter.optionIds.some((optId) => {
      const desc = index.descendantsOf(optId);
      for (const id of desc) {
        if (linkedMetaIds.has(id)) return true;
      }
      return false;
    });
  }

  // BOOLEAN filter
  if (typeof filter.boolValue === "boolean") {
    const has = dishLinks.some((l) => toId(l.meta) === facet.id);
    return has === filter.boolValue;
  }

  // RANGE filter
  if (filter.min !== undefined && filter.min !== null || filter.max !== undefined && filter.max !== null) {
    const val = readNumericValue(dish, dishLinks, facet);
    if (val === null) return false;
    if (filter.min !== undefined && filter.min !== null && val < filter.min) return false;
    if (filter.max !== undefined && filter.max !== null && val > filter.max) return false;
    return true;
  }

  return true;
}

function applyFilters(
  dishes: DishRecord[],
  linksByDish: Map<string, DishMetaRecord[]>,
  index: MetaIndex,
  filters: CatalogFilterInput[],
): DishRecord[] {
  if (!filters.length) return dishes;
  return dishes.filter((dish) => {
    const dishLinks = linksByDish.get(String(dish.id)) ?? [];
    return filters.every((f) => dishMatchesFilter(dish, dishLinks, index, f));
  });
}

function collectVisibleValues(facetId: string, index: MetaIndex): CatalogMetaRecord[] {
  const result: CatalogMetaRecord[] = [];
  const walk = (parentId: string) => {
    for (const child of index.childrenByParent.get(parentId) ?? []) {
      if (child.visible === false || child.type !== "value") continue;
      result.push(child);
      walk(child.id);
    }
  };
  walk(facetId);
  return result;
}

/**
 * Pure computation of `Group.filters` with disjunctive faceting (Yandex.Market / Ozon semantics)
 * and zero double-counting for hierarchical `TREE` options.
 */
export function computeGroupFilters(params: {
  group?: Pick<GroupRecord, "id" | "slug"> | null;
  dishes: DishRecord[];
  nodes: CatalogMetaRecord[];
  links: DishMetaRecord[];
  activeFilters?: CatalogFilterInput[];
}): GqlCatalogFilter[] {
  const { group, dishes, nodes, links, activeFilters = [] } = params;
  if (!dishes.length || !nodes.length) return [];

  const index = buildMetaIndex(nodes);
  const linksByDish = groupLinksByDish(links);
  const dishMetaSets = new Map<string, Set<string>>();
  for (const dish of dishes) {
    const dishId = String(dish.id);
    const set = new Set<string>();
    for (const l of linksByDish.get(dishId) ?? []) {
      const mid = toId(l.meta);
      if (mid) set.add(mid);
    }
    dishMetaSets.set(dishId, set);
  }

  // Candidate facets: visible `facet` nodes outside the `badges` branch.
  // A container root (like `filters`) that only groups child `facet` nodes and has no direct `value`
  // children acts as a folder, not a filter itself.
  const facets = nodes
    .filter((node) => {
      if (node.type !== "facet" || node.visible === false || !node.code) return false;
      if (node.code === "badges" || index.rootCodeOf(node.id) === "badges" || node.config?.role === "badge") {
        return false;
      }
      const allowedIds = node.config?.groupIds;
      const allowedSlugs = node.config?.groupSlugs;
      if ((Array.isArray(allowedIds) && allowedIds.length > 0) || (Array.isArray(allowedSlugs) && allowedSlugs.length > 0)) {
        const idOk = Array.isArray(allowedIds) && !!group?.id && allowedIds.includes(group.id);
        const slugOk = Array.isArray(allowedSlugs) && !!group?.slug && allowedSlugs.includes(group.slug);
        if (!idOk && !slugOk) return false;
      }
      return true;
    })
    .sort(byOrder);

  const out: GqlCatalogFilter[] = [];

  for (const facet of facets) {
    const directChildren = (index.childrenByParent.get(facet.id) ?? []).filter((c) => c.visible !== false);
    const hasChildFacets = directChildren.some((c) => c.type === "facet");
    const valueNodes = collectVisibleValues(facet.id, index);

    // Folder-only root facet (e.g. `filters` when facets sit under it)
    if (hasChildFacets && valueNodes.length === 0 && !facet.config?.sourceField && facet.valueType === "flag") {
      continue;
    }

    const otherFilters = activeFilters.filter((f) => f.code !== facet.code);
    const ownFilter = activeFilters.find((f) => f.code === facet.code);
    const baseDishes = applyFilters(dishes, linksByDish, index, otherFilters);
    const matchMode: FilterMatchMode = (facet.config?.matchMode ?? "or").toUpperCase() === "AND" ? "AND" : "OR";

    // 1. ENUM / TREE facet
    if (valueNodes.length > 0) {
      // Disjunctive for OR; conjunctive (narrowed by already-chosen options) for AND
      const countDishes =
        matchMode === "AND" && ownFilter && ownFilter.optionIds?.length
          ? applyFilters(baseDishes, linksByDish, index, [ownFilter])
          : baseDishes;

      const options: GqlCatalogFilterOption[] = [];
      for (const opt of valueNodes) {
        const desc = index.descendantsOf(opt.id);
        let universeCount = 0;
        for (const dish of dishes) {
          const set = dishMetaSets.get(String(dish.id))!;
          for (const id of desc) {
            if (set.has(id)) {
              universeCount++;
              break;
            }
          }
        }
        if (universeCount === 0) continue;

        let liveCount = 0;
        for (const dish of countDishes) {
          const set = dishMetaSets.get(String(dish.id))!;
          for (const id of desc) {
            if (set.has(id)) {
              liveCount++;
              break;
            }
          }
        }

        const pid = toId(opt.parent);
        options.push({
          id: opt.id,
          // Top-level options of the facet expose parentId = null; nested TREE values expose their parent option id
          parentId: pid === facet.id ? null : pid,
          code: opt.code ?? null,
          name: opt.title || opt.name,
          style: opt.style ?? null,
          count: liveCount,
        });
      }

      if (options.length > 0) {
        out.push({
          id: facet.id,
          code: facet.code!,
          name: facet.title || facet.name,
          kind: "ENUM",
          matchMode,
          unit: facet.unit ?? null,
          count: null,
          options,
          range: null,
        });
      }
      continue;
    }

    // 2. RANGE facet (`valueType: "number"` or built-in `config.sourceField`)
    if (facet.valueType === "number" || facet.config?.sourceField) {
      const universeValues = dishes
        .map((d) => readNumericValue(d, linksByDish.get(String(d.id)) ?? [], facet))
        .filter((v): v is number => v !== null);
      if (universeValues.length === 0) continue;

      const baseValues = baseDishes
        .map((d) => readNumericValue(d, linksByDish.get(String(d.id)) ?? [], facet))
        .filter((v): v is number => v !== null);
      const source = baseValues.length > 0 ? baseValues : universeValues;

      out.push({
        id: facet.id,
        code: facet.code!,
        name: facet.title || facet.name,
        kind: "RANGE",
        matchMode: "AND",
        unit: facet.unit ?? null,
        count: baseValues.length,
        options: null,
        range: {
          min: Math.min(...source),
          max: Math.max(...source),
        },
      });
      continue;
    }

    // 3. BOOLEAN facet (`valueType: "flag"`, no child values)
    let universeCount = 0;
    for (const dish of dishes) {
      if (dishMetaSets.get(String(dish.id))!.has(facet.id)) universeCount++;
    }
    if (universeCount === 0) continue;

    let liveCount = 0;
    for (const dish of baseDishes) {
      if (dishMetaSets.get(String(dish.id))!.has(facet.id)) liveCount++;
    }

    out.push({
      id: facet.id,
      code: facet.code!,
      name: facet.title || facet.name,
      kind: "BOOLEAN",
      matchMode: "AND",
      unit: null,
      count: liveCount,
      options: null,
      range: null,
    });
  }

  return out;
}

/** Pure faceted search combining text query, all active filters, live facet counts, sorting and paging. */
export function runCatalogSearch(params: {
  group?: Pick<GroupRecord, "id" | "slug"> | null;
  dishes: DishRecord[];
  nodes: CatalogMetaRecord[];
  links: DishMetaRecord[];
  query?: string | null;
  filters?: CatalogFilterInput[] | null;
  sort?: string | null;
  limit?: number | null;
  offset?: number | null;
}): CatalogSearchResult<DishRecord> {
  const { group, dishes, nodes, links, query, sort, limit, offset } = params;
  const activeFilters = (params.filters ?? []).filter((f) => f && f.code);
  const index = buildMetaIndex(nodes);
  const linksByDish = groupLinksByDish(links);

  const needle = (query ?? "").trim().toLowerCase();
  const queryDishes = !needle
    ? dishes
    : dishes.filter((dish) => {
        if (dish.name?.toLowerCase().includes(needle)) return true;
        if (dish.description?.toLowerCase().includes(needle)) return true;
        const dishLinks = linksByDish.get(String(dish.id)) ?? [];
        return dishLinks.some((link) => {
          const node = index.byId.get(toId(link.meta) ?? "");
          if (!node) return false;
          return (
            node.name.toLowerCase().includes(needle) ||
            (node.title?.toLowerCase().includes(needle) ?? false) ||
            (Array.isArray(node.names) && node.names.some((a) => String(a).toLowerCase().includes(needle)))
          );
        });
      });

  const matched = applyFilters(queryDishes, linksByDish, index, activeFilters);
  const filters = computeGroupFilters({
    group,
    dishes: queryDishes,
    nodes,
    links,
    activeFilters,
  });

  const sorted = [...matched].sort((a, b) => {
    switch (sort) {
      case "price_asc":
        return (a.price ?? 0) - (b.price ?? 0) || a.name.localeCompare(b.name);
      case "price_desc":
        return (b.price ?? 0) - (a.price ?? 0) || a.name.localeCompare(b.name);
      case "name_asc":
        return a.name.localeCompare(b.name);
      case "popular": {
        const aPop = (a.customData as any)?.isPopular ? 1 : 0;
        const bPop = (b.customData as any)?.isPopular ? 1 : 0;
        if (bPop !== aPop) return bPop - aPop;
        const aSales = Number((a.customData as any)?.sales30d ?? 0);
        const bSales = Number((b.customData as any)?.sales30d ?? 0);
        if (bSales !== aSales) return bSales - aSales;
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      }
      default:
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);
    }
  });

  const start = Math.max(0, offset ?? 0);
  const items = limit && limit > 0 ? sorted.slice(start, start + limit) : sorted.slice(start);

  return { items, total: matched.length, filters };
}

/** Batch-load `DishMetaItem[]` for many dishes in exactly 2 queries (0 N+1). */
export async function loadDishMetaBatch(dishIds: string[]): Promise<Map<string, GqlDishMetaItem[]>> {
  const result = new Map<string, GqlDishMetaItem[]>();
  const unique = [...new Set(dishIds.filter(Boolean))];
  if (!unique.length) return result;

  const [nodes, links] = await Promise.all([
    CatalogMeta.find!({ visible: true }),
    DishMeta.find!({ dish: unique }),
  ]);

  const index = buildMetaIndex(nodes);
  const linksByDish = groupLinksByDish(links);
  for (const id of unique) {
    result.set(id, mapDishMetaItems(id, linksByDish, index));
  }
  return result;
}

/** Compute `Group.filters` for a group from the DB in 2–3 flat queries (0 N+1). */
export async function loadGroupFilters(
  group: Pick<GroupRecord, "id" | "slug">,
  preloadedDishes?: DishRecord[],
): Promise<GqlCatalogFilter[]> {
  const dishes =
    preloadedDishes ??
    (await Dish.find!({
      parentGroup: group.id,
      parentId: null as unknown as string,
      isDeleted: false,
      enable: true,
      modifier: false,
    }));
  if (!dishes.length) return [];

  const dishIds = dishes.map((d) => String(d.id));
  const [nodes, links] = await Promise.all([
    CatalogMeta.find!({ visible: true }),
    DishMeta.find!({ dish: dishIds }),
  ]);

  return computeGroupFilters({ group, dishes, nodes, links });
}

/** Execute `catalogSearch` against the DB in flat batch queries (0 N+1). */
export async function searchCatalog(params: {
  groupId?: string | null;
  query?: string | null;
  filters?: CatalogFilterInput[] | null;
  sort?: string | null;
  limit?: number | null;
  offset?: number | null;
}): Promise<CatalogSearchResult<DishRecord>> {
  const group = params.groupId ? await Group.findOne!({ id: params.groupId }) : null;
  const criteria: Record<string, unknown> = {
    parentId: null,
    isDeleted: false,
    enable: true,
    modifier: false,
  };
  if (params.groupId) criteria.parentGroup = params.groupId;

  const dishes = await Dish.find!(criteria);
  const dishIds = dishes.map((d) => String(d.id));
  const [nodes, links] = await Promise.all([
    CatalogMeta.find!({ visible: true }),
    dishIds.length ? DishMeta.find!({ dish: dishIds }) : Promise.resolve([]),
  ]);

  return runCatalogSearch({
    group,
    dishes,
    nodes,
    links,
    query: params.query,
    filters: params.filters,
    sort: params.sort,
    limit: params.limit,
    offset: params.offset,
  });
}
