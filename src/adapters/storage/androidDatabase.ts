import { registerPlugin } from '@capacitor/core';
import type { Database, Statement, Value } from './database';

interface DatabasePlugin {
  query(call: { sql: string; params: readonly string[] }): Promise<{ rows: Record<string, Value>[] }>;
  write(call: { statements: readonly Statement[] }): Promise<void>;
}

/** DatabasePlugin.java, the native half. */
export function androidDatabase(): Database {
  const plugin = registerPlugin<DatabasePlugin>('Database');
  return {
    query: async (sql, params = []) => (await plugin.query({ sql, params })).rows,
    write: (statements) => plugin.write({ statements }),
  };
}
