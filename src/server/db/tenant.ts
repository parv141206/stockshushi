import type { Client, InStatement } from "@libsql/client";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";

/** Every table and index name. Index names are shared by the whole database, so they need the prefix too. */
const NAMES = Object.values(schema).flatMap((t) => { const c = getTableConfig(t as SQLiteTable); return [c.name, ...c.indexes.map((i) => i.config.name)]; }).concat("__drizzle_migrations");
const QUOTED = new RegExp(`(["\`])(${NAMES.join("|")})\\1`, "g");

/** Drizzle quotes every name and binds every value, so only real names match. */
export const prefixed = (sql: string, id: number) => sql.replace(QUOTED, `$1u${id}_$2$1`);

/**
 * The same database, seen by one of the other accounts: `games` is really `u2_games`, and so on.
 * Account 1 keeps the plain names. No query can forget a "whose row is this" check, because there is none to write.
 */
export function clientFor(client: Client, id: number): Client {
  if (!Number.isInteger(id) || id < 2) throw new Error("Bad account id.");
  const fix = <T,>(s: T): T => (typeof s === "string" ? prefixed(s, id) : Array.isArray(s) ? [prefixed(s[0], id), s[1]] : { ...s, sql: prefixed((s as { sql: string }).sql, id) }) as T;
  const wrap = <T extends object>(target: T): T => new Proxy(target, {
    get(t, key) {
      const value = Reflect.get(t, key, t) as unknown;
      if (typeof value !== "function") return value;
      const call = value.bind(t) as (...a: unknown[]) => unknown;
      switch (key) {
        case "execute": return (s: InStatement, ...rest: unknown[]) => call(fix(s), ...rest);
        case "batch": case "migrate": return (list: InStatement[], ...rest: unknown[]) => call(list.map(fix), ...rest);
        case "transaction": return async (...a: unknown[]) => wrap((await call(...a)) as object);
        case "executeMultiple": return (s: string) => call(prefixed(s, id));
        default: return call;
      }
    },
  });
  return wrap(client);
}
