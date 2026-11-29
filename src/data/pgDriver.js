'use strict';

// The PostgreSQL side of the database interface in db.js. `pool` is a pg Pool (or anything shaped
// like one, which is how the tests run this file without a database).

// The repositories write `?` for every parameter; PostgreSQL wants $1, $2, ... in the same order.
const numberPlaceholders = (sql) => {
  let n = 0;
  return sql.replace(/\?/g, () => `$${(n += 1)}`);
};

function wrap(client) {
  return {
    dialect: 'postgres',
    get: async (sql, params = []) => (await client.query(numberPlaceholders(sql), params)).rows[0],
    all: async (sql, params = []) => (await client.query(numberPlaceholders(sql), params)).rows,
    run: async (sql, params = []) => ({ changes: (await client.query(numberPlaceholders(sql), params)).rowCount }),
    exec: async (sql) => {
      await client.query(sql);
    },
  };
}

function createPgDriver(pool) {
  return {
    ...wrap(pool),
    // A transaction needs one connection for all its statements, so it borrows one from the pool.
    transaction: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrap(client));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

module.exports = { createPgDriver, numberPlaceholders };
