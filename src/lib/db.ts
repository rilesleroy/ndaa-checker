import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

export function projectRoot(): string {
  return process.cwd();
}

export function databasePath(): string {
  return process.env.DATABASE_PATH || path.join(projectRoot(), "data", "ndaa-checker.sqlite");
}

const globalForDb = globalThis as unknown as { ndaaDb?: Database.Database };

export function openDatabase(file = databasePath()): Database.Database {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  return db;
}

export function getDb(): Database.Database {
  if (!globalForDb.ndaaDb) {
    const db = openDatabase();
    const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'rules'").get();
    if (!table) {
      db.close();
      throw new Error("Database is not initialized. From the project root, run npm run setup.");
    }
    globalForDb.ndaaDb = db;
  }
  return globalForDb.ndaaDb;
}

export function resetDbCache(): void {
  if (globalForDb.ndaaDb) {
    globalForDb.ndaaDb.close();
    globalForDb.ndaaDb = undefined;
  }
}
