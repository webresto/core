"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const association_id_1 = require("../lib/association-id");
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
    },
    /** Product / dish reference */
    dish: {
        model: "dish",
        required: true,
    },
    /** CatalogMeta node reference */
    meta: {
        model: "catalogmeta",
        required: true,
    },
    /** Numeric value for `valueType: "number"` characteristics (e.g. diagonal 27, refresh 144) */
    numValue: {
        type: "number",
        allowNull: true,
    },
    /** Text value for `valueType: "text"` characteristics */
    textValue: {
        type: "string",
        allowNull: true,
    },
    /** Origin of the link: `"erp"` (managed by sync) or `"manual"` (managed in admin) */
    source: {
        type: "string",
        defaultsTo: "manual",
    },
};
let Model = {
    async beforeCreate(init, cb) {
        try {
            if (!init.source)
                init.source = "manual";
            const metaId = (0, association_id_1.toId)(init.meta);
            if (metaId) {
                const node = await CatalogMeta.findOne({ id: metaId });
                if (!node) {
                    throw new Error(`CatalogMeta ${metaId} not found`);
                }
                // Container facets that hold selectable value options must not be linked directly to a dish;
                // boolean flag facets (no child options) and number/text facets may be linked directly.
                if (node.type === "facet" && node.valueType === "flag") {
                    const childValues = await CatalogMeta.find({ parent: metaId, type: "value" });
                    if (childValues.length > 0) {
                        throw new Error(`Cannot link container facet "${node.name}" directly to a dish; link one of its value nodes`);
                    }
                }
            }
            cb();
        }
        catch (error) {
            cb(error instanceof Error ? error.message : String(error));
        }
    },
    afterCreate(record, cb) {
        emitter.emit("core:catalog-meta-changed", record);
        cb();
    },
    afterUpdate(record, cb) {
        emitter.emit("core:catalog-meta-changed", record);
        cb();
    },
    afterDestroy(record, cb) {
        emitter.emit("core:catalog-meta-changed", record);
        cb();
    },
};
module.exports = {
    primaryKey: "id",
    attributes: attributes,
    ...Model,
};
