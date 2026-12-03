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
 * The JSON fields of a notification were created as `text` (20260406130000-add-notification-model and the migrations
 * after it), while the model declares them `json`. On Postgres they came back as strings: the escalation of an unread
 * notification did not see the channels it had used and sent the same one again - a login code went by SMS every
 * NOTIFICATION_UNREAD_ESCALATION_MINUTES, forever (it is important: no limit of channels), - and the log of a
 * notification was not written (`logs.push is not a function`). sails-disk keeps JSON as it is, which is why the tests
 * of the core did not see it.
 *
 * changeColumn of db-migrate-pg casts the values itself (USING "<column>"::json): the app wrote them with
 * JSON.stringify, so every one is JSON. The columns were nullable without a default and stay so.
 *
 * The notifications sent before are done with: their escalation saw no channel it had used, and with the columns read
 * right it would send them again - login codes of weeks ago. They are marked exhausted once; db-migrate has no
 * update of rows, hence runSql.
 */
const COLUMNS = ['data', 'context', 'channels', 'requestedChannels', 'logs'];

exports.up = function (db, callback) {
  async.series([
    ...COLUMNS.map((column) => (cb) => db.changeColumn('notification', column, { type: 'json', notNull: false }, cb)),
    (cb) => db.runSql(`UPDATE notification SET "escalationExhausted" = true WHERE status = 'sent' AND "escalationExhausted" IS NOT TRUE`, cb),
  ], callback);
};

exports.down = function (db, callback) {
  async.series(COLUMNS.map((column) => (cb) => db.changeColumn('notification', column, { type: 'text', notNull: false }, cb)), callback);
};

exports._meta = {
  "version": 1
};
