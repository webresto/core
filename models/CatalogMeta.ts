import ORM from "../interfaces/ORM";
import { ORMModel } from "../interfaces/ORMModel";
import { v4 as uuid } from "uuid";
import { toId } from "../lib/association-id";

export type CatalogMetaType = "facet" | "value";
export type CatalogMetaValueType = "flag" | "number" | "text";

export const CATALOG_META_TYPES: readonly CatalogMetaType[] = ["facet", "value"];
export const CATALOG_META_VALUE_TYPES: readonly CatalogMetaValueType[] = ["flag", "number", "text"];

export interface CatalogMetaStyle {
  background?: string;
  color?: string;
  icon?: string;
}

export interface CatalogMetaConfig {
  matchMode?: "or" | "and";
  sourceField?: string;
  groupIds?: string[];
  groupSlugs?: string[];
  role?: "filter" | "badge" | "spec";
}

export interface CatalogMetaExternal {
  source?: string;
  refs?: string[];
}

/**
 * Catalog metadata and faceted characteristics graph: one flat table, one row per node.
 *
 * Follows the same graph principle as `Address`: a node knows only its `parent`, its `type`
 * (`facet` container/axis or `value` option) and its `valueType` (`flag`, `number`, `text`).
 * There is no separate kind table, no `ancestors` column and no UI boolean columns like
 * `showAsFilter` / `showAsBadge` — the branch under the root (`filters`, `badges`, or
 * category-specific facets) defines the node's role.
 */
let attributes = {
  /** UUID primary key */
  id: {
    type: "string",
  } as unknown as string,

  /** Parent node in the graph. Null means a root node (e.g. `filters`, `badges`, or a top-level facet). */
  parent: {
    model: "catalogmeta",
  } as unknown as CatalogMetaRecord | string | null,

  /** Node role in the graph: `"facet"` (axis / container) or `"value"` (selectable option). */
  type: {
    type: "string",
    required: true,
  } as unknown as CatalogMetaType,

  /** Data shape for characteristics: `"flag"` (enum/boolean), `"number"` (range/numeric), `"text"`. */
  valueType: {
    type: "string",
    defaultsTo: "flag",
  } as unknown as CatalogMetaValueType,

  /** Stable machine code (e.g. `"filters"`, `"badges"`, `"resolution"`, `"4k"`, `"diagonal"`). */
  code: {
    type: "string",
    allowNull: true,
  } as unknown as string | null,

  /** External identifier from ERP / RMS, if synced from outside. */
  rmsId: {
    type: "string",
    allowNull: true,
  } as unknown as string | null,

  /** Canonical name (updated by external sync). */
  name: {
    type: "string",
    required: true,
  } as unknown as string,

  /** Optional display override set in the admin panel (never overwritten by sync). */
  title: {
    type: "string",
    allowNull: true,
  } as unknown as string | null,

  /** Aliases and synonyms for search and matching. */
  names: {
    type: "json",
    defaultsTo: [],
  } as unknown as string[],

  /** Measurement unit for numeric facets (e.g. `"″"`, `"Гц"`, `"мм"`, `"ккал"`). */
  unit: {
    type: "string",
    allowNull: true,
  } as unknown as string | null,

  /** Optional visual metadata (badge colors, icon key). */
  style: {
    type: "json",
  } as unknown as CatalogMetaStyle | null,

  /** Facet behaviour config (`matchMode`, `sourceField`, `groupSlugs`, `role`). */
  config: {
    type: "json",
  } as unknown as CatalogMetaConfig | null,

  /** Display order among siblings. */
  sortOrder: {
    type: "number",
    defaultsTo: 0,
  } as unknown as number,

  /** Whether this node is visible on the storefront. */
  visible: {
    type: "boolean",
    defaultsTo: true,
  } as unknown as boolean,

  /** External sync references (`{ source, refs }`) when multiple ERP IDs merge into one node. */
  external: {
    type: "json",
  } as unknown as CatalogMetaExternal | null,
};

type attributes = typeof attributes;
export interface CatalogMetaRecord extends attributes, ORM {}

const MAX_GRAPH_DEPTH = 16;

async function assertNode(values: Partial<CatalogMetaRecord>): Promise<void> {
  if (values.type !== undefined && !CATALOG_META_TYPES.includes(values.type)) {
    throw new Error(`CatalogMeta type "${values.type}" is unknown`);
  }

  if (values.valueType !== undefined && !CATALOG_META_VALUE_TYPES.includes(values.valueType)) {
    throw new Error(`CatalogMeta valueType "${values.valueType}" is unknown`);
  }

  const parentId = toId(values.parent);

  if (parentId) {
    if (values.id && parentId === values.id) {
      throw new Error(`CatalogMeta ${values.id} cannot be its own parent`);
    }

    const parent = await CatalogMeta.findOne!({ id: parentId });
    if (!parent) {
      throw new Error(`CatalogMeta parent ${parentId} not found`);
    }

    if (values.type === "facet" && parent.type === "value") {
      throw new Error(`CatalogMeta facet "${values.name ?? values.id ?? ""}" cannot hang under a value node`);
    }

    // Cycle and depth guard
    let cursor: string | null = toId(parent.parent);
    let depth = 1;
    while (cursor) {
      if (values.id && cursor === values.id) {
        throw new Error(`CatalogMeta parent cycle detected for ${values.id}`);
      }
      depth++;
      if (depth > MAX_GRAPH_DEPTH) {
        throw new Error(`CatalogMeta graph depth exceeds ${MAX_GRAPH_DEPTH}`);
      }
      const next = await CatalogMeta.findOne!({ id: cursor });
      if (!next) break;
      cursor = toId(next.parent);
    }
  }

  // Twin guard: no duplicate (parent, type, name)
  if (values.type && values.name) {
    const siblings = await CatalogMeta.find!({
      parent: parentId ?? null,
      type: values.type,
      name: values.name,
    });
    const twin = siblings.find((one) => one.id !== values.id);
    if (twin) {
      throw new Error(`CatalogMeta "${values.name}" of type "${values.type}" already exists under this parent`);
    }
  }
}

let Model = {
  async beforeCreate(init: CatalogMetaRecord, cb: (err?: string) => void) {
    try {
      if (!init.id) init.id = uuid();
      if (!init.valueType) init.valueType = "flag";
      if (init.sortOrder === undefined || init.sortOrder === null) init.sortOrder = 0;
      if (init.visible === undefined || init.visible === null) init.visible = true;
      if (!Array.isArray(init.names)) init.names = [];
      await assertNode(init);
      cb();
    } catch (error) {
      cb(error instanceof Error ? error.message : String(error));
    }
  },

  async beforeUpdate(values: Partial<CatalogMetaRecord>, cb: (err?: string) => void) {
    try {
      await assertNode(values);
      cb();
    } catch (error) {
      cb(error instanceof Error ? error.message : String(error));
    }
  },

  afterCreate(record: CatalogMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },

  afterUpdate(record: CatalogMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },

  afterDestroy(record: CatalogMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },

  /** Ancestor chain from root down to `id` (inclusive). */
  async path(id: string): Promise<CatalogMetaRecord[]> {
    const chain: CatalogMetaRecord[] = [];
    let current: string | null = id;
    while (current && chain.length < MAX_GRAPH_DEPTH + 1) {
      const node = await CatalogMeta.findOne!({ id: current });
      if (!node) break;
      chain.unshift(node);
      current = toId(node.parent);
    }
    return chain;
  },

  /** The node itself and every descendant beneath it. */
  async descendants(id: string): Promise<CatalogMetaRecord[]> {
    const all = await CatalogMeta.find!({});
    const byId = new Map(all.map((n) => [n.id, n]));
    const children = new Map<string, CatalogMetaRecord[]>();
    for (const node of all) {
      const pid = toId(node.parent);
      if (!pid) continue;
      const list = children.get(pid);
      if (list) list.push(node);
      else children.set(pid, [node]);
    }
    const start = byId.get(id);
    if (!start) return [];
    const result: CatalogMetaRecord[] = [];
    const stack: CatalogMetaRecord[] = [start];
    const seen = new Set<string>();
    while (stack.length) {
      const cur = stack.pop()!;
      if (seen.has(cur.id)) continue;
      seen.add(cur.id);
      result.push(cur);
      for (const child of children.get(cur.id) ?? []) stack.push(child);
    }
    return result;
  },

  /** Search nodes by name, title or aliases, optionally narrowed by parent and/or type. */
  async search(params: { parent?: string | null; type?: CatalogMetaType; query?: string }): Promise<CatalogMetaRecord[]> {
    const criteria: Record<string, unknown> = {};
    if (params.parent !== undefined) criteria.parent = params.parent;
    if (params.type !== undefined) criteria.type = params.type;
    const nodes = await CatalogMeta.find!(criteria);
    const needle = (params.query ?? "").trim().toLowerCase();
    const matched = !needle
      ? nodes
      : nodes.filter((node) => {
          if (node.name?.toLowerCase().includes(needle)) return true;
          if (node.title?.toLowerCase().includes(needle)) return true;
          if (node.code?.toLowerCase().includes(needle)) return true;
          return Array.isArray(node.names) && node.names.some((alias) => String(alias).toLowerCase().includes(needle));
        });
    return matched.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name));
  },

  /** Ensure default system root branches (`filters`, `badges`) exist. */
  async ensureSystemRoots(): Promise<{ filters: CatalogMetaRecord; badges: CatalogMetaRecord }> {
    const ensure = async (code: string, name: string, sortOrder: number, config: CatalogMetaConfig) => {
      const existing = await CatalogMeta.findOne!({ parent: null, code });
      if (existing) return existing;
      return await CatalogMeta.create!({
        parent: null,
        type: "facet",
        valueType: "flag",
        code,
        name,
        sortOrder,
        visible: true,
        config,
      }).fetch();
    };
    const filters = await ensure("filters", "Filters", 0, { role: "filter", matchMode: "or" });
    const badges = await ensure("badges", "Badges", 1000, { role: "badge" });
    return { filters, badges };
  },
};

module.exports = {
  primaryKey: "id",
  attributes: attributes,
  ...Model,
};

declare global {
  const CatalogMeta: typeof Model & ORMModel<CatalogMetaRecord, never>;
}
