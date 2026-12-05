// MySQL/MariaDB access layer. Hostinger web hosting provides MySQL-compatible
// databases only, so the PostgreSQL candidate was ported (see docs/ADR-001-MYSQL.md).
import mysql from 'mysql2/promise';
import {readdir, readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const migrationsDir = fileURLToPath(new URL('../database/mysql/', import.meta.url));
const datetime = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

// DATETIME columns come back as UTC strings; expose ISO 8601 so Safari can parse them.
function normalize(row) {
  for (const key of Object.keys(row)) {
    const value = row[key];
    if (typeof value === 'string' && datetime.test(value)) row[key] = value.replace(' ', 'T') + 'Z';
  }
  return row;
}

function wrap(executor) {
  return {
    async query(sql, params = []) {
      const [result] = await executor.query(sql, params);
      if (Array.isArray(result)) return {rows: result.map(normalize), rowCount: result.length};
      return {rows: [], rowCount: result.affectedRows, insertId: result.insertId};
    }
  };
}

export function createPool(url = process.env.DATABASE_URL) {
  if (!url || !/^mysql:\/\//.test(url)) throw Error('DATABASE_URL must be a mysql:// connection string');
  const pool = mysql.createPool({
    uri: url, connectionLimit: Number(process.env.DB_POOL_SIZE || 5), waitForConnections: true,
    dateStrings: true, timezone: 'Z', supportBigNumbers: true, bigNumberStrings: true,
    decimalNumbers: false, multipleStatements: false, charset: 'utf8mb4'
  });
  pool.on('connection', connection => connection.query("SET time_zone = '+00:00'"));
  const api = wrap(pool);
  return {
    ...api,
    async connect() {
      const connection = await pool.getConnection();
      return {...wrap(connection), release: () => connection.release()};
    },
    async transaction(work) {
      const connection = await pool.getConnection();
      const db = wrap(connection);
      try {
        await connection.query('START TRANSACTION');
        const result = await work(db);
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        connection.release();
      }
    },
    end: () => pool.end()
  };
}

export function splitStatements(sql) {
  return sql.split('\n').filter(line => !line.trim().startsWith('--')).join('\n')
    .split(/;\s*(?:\n|$)/).map(s => s.trim()).filter(Boolean);
}

// Applies pending migrations in filename order. DDL commits implicitly in MySQL,
// so each statement is applied once and a migration is recorded only after all succeed.
export async function migrate(pool, log = () => {}) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations(name VARCHAR(200) NOT NULL PRIMARY KEY, applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB');
  const applied = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const files = (await readdir(migrationsDir)).filter(f => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    for (const statement of splitStatements(await readFile(migrationsDir + file, 'utf8'))) await pool.query(statement);
    await pool.query('INSERT INTO schema_migrations(name) VALUES(?)', [file]);
    log('Applied migration ' + file);
  }
}
