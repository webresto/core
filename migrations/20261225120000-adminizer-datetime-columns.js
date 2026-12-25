'use strict';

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
 * The media manager and notification tables of Adminizer were created with `createdAt`/`updatedAt` as `bigint`, while
 * the models declare them `datetime`: Waterline sends an ISO string and Postgres refuses it ('invalid input syntax for
 * type bigint: "2026-12-25T06:02:12.682Z"'), so no file can be uploaded in the admin panel.
 *
 * sails-adminpanel has since rewritten its old migration to create `timestamptz`, which helps a fresh database only:
 * a migration that has run is not run again. Columns that are `bigint` are converted from epoch milliseconds; a
 * database where they are already `timestamptz`, or a table that is not there, is left alone.
 */
const TABLES = ['mediamanagerap', 'mediamanagermetaap', 'mediamanagerassociationsap', 'notificationap'];

exports.up = function (db, callback) {
  db.runSql(`
    DO $$
    DECLARE c record;
    BEGIN
      FOR c IN
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name IN (${TABLES.map((table) => `'${table}'`).join(', ')})
          AND column_name IN ('createdAt', 'updatedAt')
          AND data_type = 'bigint'
      LOOP
        EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE timestamptz USING to_timestamp(%I / 1000.0)',
          c.table_name, c.column_name, c.column_name);
      END LOOP;
    END $$;
  `, callback);
};

// Nothing to undo: `bigint` is the broken state, and a database created with `timestamptz` never had it.
exports.down = function (db, callback) {
  callback();
};

exports._meta = {
  "version": 1
};
