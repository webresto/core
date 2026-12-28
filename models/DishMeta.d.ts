import ORM from "../interfaces/ORM";
import { ORMModel } from "../interfaces/ORMModel";
import { OptionalAll } from "../interfaces/toolsTS";
import { DishRecord } from "./Dish";
import { CatalogMetaRecord } from "./CatalogMeta";
export type DishMetaSource = "erp" | "manual";
/**
 * Intermediate model linking a `Dish` to a `CatalogMeta` node (like `SelectedMediaFile`).
 *
 * Holds the link `source` so external sync updates only its own rows and leaves manual links
 * untouched, plus optional `numValue` / `textValue` for numeric or free-text characteristics
 * (e.g. monitor diagonal `27`, refresh rate `144`, watch case diameter `42`).
 */
declare let attributes: {
    id: number;
    /** Product / dish reference */
    dish: DishRecord | string;
    /** CatalogMeta node reference */
    meta: CatalogMetaRecord | string;
    /** Numeric value for `valueType: "number"` characteristics (e.g. diagonal 27, refresh 144) */
    numValue: number | null;
    /** Text value for `valueType: "text"` characteristics */
    textValue: string | null;
    /** Origin of the link: `"erp"` (managed by sync) or `"manual"` (managed in admin) */
    source: DishMetaSource;
};
type attributes = typeof attributes;
export interface DishMetaRecord extends OptionalAll<attributes>, ORM {
}
declare let Model: {
    beforeCreate(init: DishMetaRecord, cb: (err?: string) => void): Promise<void>;
    afterCreate(record: DishMetaRecord, cb: (err?: string) => void): void;
    afterUpdate(record: DishMetaRecord, cb: (err?: string) => void): void;
    afterDestroy(record: DishMetaRecord, cb: (err?: string) => void): void;
};
declare global {
    const DishMeta: typeof Model & ORMModel<DishMetaRecord, never>;
}
export {};
