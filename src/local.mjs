import { DatabaseSync } from 'node:sqlite';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  chmodSync,
  writeFileSync,
  existsSync,
  unlinkSync,
} from 'node:fs';
import { join } from 'node:path';
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export async function localEnvironment(dir, overrides = {}) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  mkdirSync(join(dir, 'files'), { recursive: true, mode: 0o700 });
  const path = join(dir, 'vianu.sqlite');
  const db = new DatabaseSync(path);
  chmodSync(path, 0o600);
  db.exec(
    'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY,hash TEXT NOT NULL)',
  );
  const folder = new URL('../drizzle/', import.meta.url);
  for (const file of readdirSync(folder)
    .filter((s) => s.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync(new URL(file, folder), 'utf8'),
      hash = createHash('sha256').update(sql).digest('hex'),
      prev = db.prepare('SELECT hash FROM migrations WHERE name=?').get(file);
    if (prev) {
      if (prev.hash !== hash) throw Error('Migração aplicada foi alterada: ' + file);
      continue;
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      db.prepare('INSERT INTO migrations VALUES(?,?)').run(file, hash);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const statement = (sql, args = []) => ({
    bind: (...v) => statement(sql, v),
    first: () => db.prepare(sql).get(...args) ?? null,
    all: () => ({ results: db.prepare(sql).all(...args) }),
    run: () => ({ meta: db.prepare(sql).run(...args) }),
  });
  const filePath = (k) => {
    if (!/^[a-f0-9-]{36}$/.test(k)) throw Error('Chave inválida');
    return join(dir, 'files', k);
  };
  return {
    ...process.env,
    ...overrides,
    LOCAL: true,
    peer: 'local',
    close: () => db.close(),
    DB: {
      prepare: statement,
      batch: (stmts) => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const r = stmts.map((s) => s.run());
          db.exec('COMMIT');
          return r;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      },
    },
    BUCKET: {
      put: async (k, data) => writeFileSync(filePath(k), new Uint8Array(data), { mode: 0o600 }),
      get: async (k) => (existsSync(filePath(k)) ? { body: readFileSync(filePath(k)) } : null),
      delete: async (k) => {
        if (existsSync(filePath(k))) unlinkSync(filePath(k));
      },
    },
    hashPassword: async (p) => {
      const s = randomBytes(16).toString('hex');
      return s + ':' + (await derive(p, s, 64, { N: 32768, maxmem: 67108864 })).toString('hex');
    },
    checkPassword: async (p, hash) => {
      const [s, h] = (hash || '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
      const got = await derive(p, s, 64, { N: 32768, maxmem: 67108864 });
      return !!hash && timingSafeEqual(got, Buffer.from(h, 'hex'));
    },
  };
}
