"use strict";

var async = require("async");
var dbm;
var type;
var seed;

/**
 * We receive the dbmigrate dependency from dbmigrate initially.
 * This enables us to not have to rely on NODE_PATH.
 */
exports.setup = function (options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

/**
 * Dish.source / Group.source (+ sourceRef): which menu import manages the record.
 * null — the correct backfill: existing records are manual/legacy, no import may hide them.
 */
exports.up = function (db, callback) {
  async.series([
    (cb) => db.addColumn("dish", "source", { type: "string", notNull: false }, cb),
    (cb) => db.addColumn("dish", "sourceRef", { type: "string", notNull: false }, cb),
    (cb) => db.addColumn("group", "source", { type: "string", notNull: false }, cb),
    (cb) => db.addColumn("group", "sourceRef", { type: "string", notNull: false }, cb),
  ], callback);
};

exports.down = function (db, callback) {
  async.series([
    (cb) => db.removeColumn("dish", "source", cb),
    (cb) => db.removeColumn("dish", "sourceRef", cb),
    (cb) => db.removeColumn("group", "source", cb),
    (cb) => db.removeColumn("group", "sourceRef", cb),
  ], callback);
};

exports._meta = {
  version: 1,
};
