'use strict';

var async = require('async');
var dbm;
var type;
var seed;

exports.setup = function (options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

/**
 * `catalogmeta` and `dishmeta` — graph-based catalog metadata, characteristics, filters and badges.
 *
 * `catalogmeta` uses UUID `text` primary keys (matching `dish`, `group`, `address`) and a nullable
 * self-referencing `parent`. `dishmeta` is the intermediate link table with a unique `(dish, meta)`
 * index, `source` (`erp` | `manual`), and optional `numValue` / `textValue` for range/text facets.
 */
exports.up = function (db, callback) {
  async.series([
    (cb) => db.createTable('catalogmeta', {
      columns: {
        id: { type: 'text', primaryKey: true },
        parent: { type: 'text', notNull: false },
        type: { type: 'text', notNull: true },
        valueType: { type: 'text', notNull: true, defaultValue: 'flag' },
        code: { type: 'text', notNull: false },
        rmsId: { type: 'text', notNull: false },
        name: { type: 'text', notNull: true },
        title: { type: 'text', notNull: false },
        names: { type: 'json', notNull: false },
        unit: { type: 'text', notNull: false },
        style: { type: 'json', notNull: false },
        config: { type: 'json', notNull: false },
        sortOrder: { type: 'int', notNull: true, defaultValue: 0 },
        visible: { type: 'boolean', notNull: true, defaultValue: true },
        external: { type: 'json', notNull: false },
        createdAt: { type: 'bigint', notNull: false },
        updatedAt: { type: 'bigint', notNull: false },
      },
    }, cb),

    (cb) => db.addIndex('catalogmeta', 'catalogmeta_parent_idx', ['parent'], false, cb),
    (cb) => db.addIndex('catalogmeta', 'catalogmeta_code_idx', ['code'], false, cb),
    (cb) => db.addIndex('catalogmeta', 'catalogmeta_rms_id_idx', ['rmsId'], false, cb),
    (cb) => db.addForeignKey('catalogmeta', 'catalogmeta', 'catalogmeta_parent_fk',
      { parent: 'id' }, { onDelete: 'SET NULL', onUpdate: 'NO ACTION' }, cb),

    (cb) => db.createTable('dishmeta', {
      columns: {
        id: { type: 'int', primaryKey: true, autoIncrement: true },
        dish: { type: 'text', notNull: true },
        meta: { type: 'text', notNull: true },
        numValue: { type: 'double precision', notNull: false },
        textValue: { type: 'text', notNull: false },
        source: { type: 'text', notNull: true, defaultValue: 'manual' },
        createdAt: { type: 'bigint', notNull: false },
        updatedAt: { type: 'bigint', notNull: false },
      },
    }, cb),

    (cb) => db.addIndex('dishmeta', 'dishmeta_dish_idx', ['dish'], false, cb),
    (cb) => db.addIndex('dishmeta', 'dishmeta_meta_idx', ['meta'], false, cb),
    (cb) => db.addIndex('dishmeta', 'dishmeta_dish_meta_unique', ['dish', 'meta'], true, cb),
    (cb) => db.addForeignKey('dishmeta', 'dish', 'dishmeta_dish_fk',
      { dish: 'id' }, { onDelete: 'CASCADE', onUpdate: 'NO ACTION' }, cb),
    (cb) => db.addForeignKey('dishmeta', 'catalogmeta', 'dishmeta_meta_fk',
      { meta: 'id' }, { onDelete: 'CASCADE', onUpdate: 'NO ACTION' }, cb),
  ], callback);
};

exports.down = function (db, callback) {
  async.series([
    (cb) => db.dropTable('dishmeta', cb),
    (cb) => db.dropTable('catalogmeta', cb),
  ], callback);
};

exports._meta = {
  "version": 1
};
