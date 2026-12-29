import { DatabaseSync } from 'node:sqlite';
import type { Database } from '../src/adapters/storage/database';

/** Node's SQLite behind the same port as Android's. */
export function nodeDatabase(db = new DatabaseSync(':memory:')): Database {
  return {
    query: async (sql, params = []) => db.prepare(sql).all(...params) as Record<string, string | number | null>[],
    write: async (statements) => {
      db.exec('BEGIN');
      try {
        for (const { sql, params } of statements) db.prepare(sql).run(...params);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}
