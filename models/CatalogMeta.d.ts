import ORM from "../interfaces/ORM";
import { ORMModel } from "../interfaces/ORMModel";
export type CatalogMetaType = "facet" | "value";
export type CatalogMetaValueType = "flag" | "number" | "text";
export declare const CATALOG_META_TYPES: readonly CatalogMetaType[];
export declare const CATALOG_META_VALUE_TYPES: readonly CatalogMetaValueType[];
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
declare let attributes: {
    /** UUID primary key */
    id: string;
    /** Parent node in the graph. Null means a root node (e.g. `filters`, `badges`, or a top-level facet). */
    parent: CatalogMetaRecord | string | null;
    /** Node role in the graph: `"facet"` (axis / container) or `"value"` (selectable option). */
    type: CatalogMetaType;
    /** Data shape for characteristics: `"flag"` (enum/boolean), `"number"` (range/numeric), `"text"`. */
    valueType: CatalogMetaValueType;
    /** Stable machine code (e.g. `"filters"`, `"badges"`, `"resolution"`, `"4k"`, `"diagonal"`). */
    code: string | null;
    /** External identifier from ERP / RMS, if synced from outside. */
    rmsId: string | null;
    /** Canonical name (updated by external sync). */
    name: string;
    /** Optional display override set in the admin panel (never overwritten by sync). */
    title: string | null;
    /** Aliases and synonyms for search and matching. */
    names: string[];
    /** Measurement unit for numeric facets (e.g. `"″"`, `"Гц"`, `"мм"`, `"ккал"`). */
    unit: string | null;
    /** Optional visual metadata (badge colors, icon key). */
    style: CatalogMetaStyle | null;
    /** Facet behaviour config (`matchMode`, `sourceField`, `groupSlugs`, `role`). */
    config: CatalogMetaConfig | null;
    /** Display order among siblings. */
    sortOrder: number;
    /** Whether this node is visible on the storefront. */
    visible: boolean;
    /** External sync references (`{ source, refs }`) when multiple ERP IDs merge into one node. */
    external: CatalogMetaExternal | null;
};
type attributes = typeof attributes;
export interface CatalogMetaRecord extends attributes, ORM {
}
declare let Model: {
    beforeCreate(init: CatalogMetaRecord, cb: (err?: string) => void): Promise<void>;
    beforeUpdate(values: Partial<CatalogMetaRecord>, cb: (err?: string) => void): Promise<void>;
    afterCreate(record: CatalogMetaRecord, cb: (err?: string) => void): void;
    afterUpdate(record: CatalogMetaRecord, cb: (err?: string) => void): void;
    afterDestroy(record: CatalogMetaRecord, cb: (err?: string) => void): void;
    /** Ancestor chain from root down to `id` (inclusive). */
    path(id: string): Promise<CatalogMetaRecord[]>;
    /** The node itself and every descendant beneath it. */
    descendants(id: string): Promise<CatalogMetaRecord[]>;
    /** Search nodes by name, title or aliases, optionally narrowed by parent and/or type. */
    search(params: {
        parent?: string | null;
        type?: CatalogMetaType;
        query?: string;
    }): Promise<CatalogMetaRecord[]>;
    /** Ensure default system root branches (`filters`, `badges`) exist. */
    ensureSystemRoots(): Promise<{
        filters: CatalogMetaRecord;
        badges: CatalogMetaRecord;
    }>;
};
declare global {
    const CatalogMeta: typeof Model & ORMModel<CatalogMetaRecord, never>;
}
export {};
