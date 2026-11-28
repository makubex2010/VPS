import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface D1Result<T> {
  results: T[];
  success: boolean;
  meta: { changes?: number; duration?: number; last_row_id?: number; [key: string]: unknown };
}
export interface D1PreparedStatement {
  bind(...values: (string | number | null | ArrayBuffer)[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}
export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
}
type CloudflareEnv = { DB: D1Database };

export function getD1(): D1Database {
  const { env } = getCloudflareContext();
  const db = (env as unknown as CloudflareEnv).DB;
  if (!db) throw new Error("Cloudflare D1 binding DB is missing");
  return db;
}
