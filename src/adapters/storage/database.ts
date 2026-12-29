export type Value = string | number | null;

export interface Statement {
  readonly sql: string;
  readonly params: readonly Value[];
}

/** SQLite, wherever it runs: Android's own in the app, Node's in the tests. */
export interface Database {
  /** `params` are text: a query that compares or limits by number must CAST them. */
  query(sql: string, params?: readonly string[]): Promise<readonly Record<string, Value>[]>;
  /** All the statements in one transaction, or none. */
  write(statements: readonly Statement[]): Promise<void>;
}
