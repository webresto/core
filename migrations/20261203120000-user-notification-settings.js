'use strict';

var async = require('async');
var dbm;
var type;
var seed;

/**
 * We receive the dbmigrate dependency from dbmigrate initially.
 * This enables us to not have to rely on NODE_PATH.
 */
exports.setup = function(options, seedLink) {
  dbm = options.dbmigrate;
  type = dbm.dataType;
  seed = seedLink;
};

/**
 * User.notificationSettings: the notifications the customer switched off in the profile, by the setting of an event
 * ({ "order-status": false }). null, or a setting not named — on: the correct backfill, nobody has switched anything off.
 */
exports.up = function (db, callback) {
  async.series([
    (cb) => db.addColumn('user', 'notificationSettings', { type: 'json', notNull: false }, cb),
  ], callback);
};

exports.down = function (db, callback) {
  async.series([
    (cb) => db.removeColumn('user', 'notificationSettings', cb),
  ], callback);
};

exports._meta = {
  "version": 1
};
