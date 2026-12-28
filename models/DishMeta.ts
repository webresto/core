import ORM from "../interfaces/ORM";
import { ORMModel } from "../interfaces/ORMModel";
import { OptionalAll } from "../interfaces/toolsTS";
import { DishRecord } from "./Dish";
import { CatalogMetaRecord } from "./CatalogMeta";
import { toId } from "../lib/association-id";

export type DishMetaSource = "erp" | "manual";

/**
 * Intermediate model linking a `Dish` to a `CatalogMeta` node (like `SelectedMediaFile`).
 *
 * Holds the link `source` so external sync updates only its own rows and leaves manual links
 * untouched, plus optional `numValue` / `textValue` for numeric or free-text characteristics
 * (e.g. monitor diagonal `27`, refresh rate `144`, watch case diameter `42`).
 */
let attributes = {
  id: {
    type: "number",
    autoIncrement: true,
  } as unknown as number,

  /** Product / dish reference */
  dish: {
    model: "dish",
    required: true,
  } as unknown as DishRecord | string,

  /** CatalogMeta node reference */
  meta: {
    model: "catalogmeta",
    required: true,
  } as unknown as CatalogMetaRecord | string,

  /** Numeric value for `valueType: "number"` characteristics (e.g. diagonal 27, refresh 144) */
  numValue: {
    type: "number",
    allowNull: true,
  } as unknown as number | null,

  /** Text value for `valueType: "text"` characteristics */
  textValue: {
    type: "string",
    allowNull: true,
  } as unknown as string | null,

  /** Origin of the link: `"erp"` (managed by sync) or `"manual"` (managed in admin) */
  source: {
    type: "string",
    defaultsTo: "manual",
  } as unknown as DishMetaSource,
};

type attributes = typeof attributes;
export interface DishMetaRecord extends OptionalAll<attributes>, ORM {}

let Model = {
  async beforeCreate(init: DishMetaRecord, cb: (err?: string) => void) {
    try {
      if (!init.source) init.source = "manual";
      const metaId = toId(init.meta);
      if (metaId) {
        const node = await CatalogMeta.findOne!({ id: metaId });
        if (!node) {
          throw new Error(`CatalogMeta ${metaId} not found`);
        }
        // Container facets that hold selectable value options must not be linked directly to a dish;
        // boolean flag facets (no child options) and number/text facets may be linked directly.
        if (node.type === "facet" && node.valueType === "flag") {
          const childValues = await CatalogMeta.find!({ parent: metaId, type: "value" });
          if (childValues.length > 0) {
            throw new Error(`Cannot link container facet "${node.name}" directly to a dish; link one of its value nodes`);
          }
        }
      }
      cb();
    } catch (error) {
      cb(error instanceof Error ? error.message : String(error));
    }
  },

  afterCreate(record: DishMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },

  afterUpdate(record: DishMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },

  afterDestroy(record: DishMetaRecord, cb: (err?: string) => void) {
    emitter.emit("core:catalog-meta-changed", record);
    cb();
  },
};

module.exports = {
  primaryKey: "id",
  attributes: attributes,
  ...Model,
};

declare global {
  const DishMeta: typeof Model & ORMModel<DishMetaRecord, never>;
}
