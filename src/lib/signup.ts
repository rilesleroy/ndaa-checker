import type Database from "better-sqlite3";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function addSignup(db: Database.Database, email: string, source: string): { status: "saved" | "exists" | "invalid" } {
  const cleaned = email.trim().toLowerCase();
  if (!EMAIL.test(cleaned) || cleaned.length > 200) return { status: "invalid" };
  const existing = db.prepare("SELECT id FROM signups WHERE email = ?").get(cleaned);
  if (existing) return { status: "exists" };
  db.prepare("INSERT INTO signups (email, created_at, source) VALUES (?, ?, ?)").run(cleaned, new Date().toISOString(), source.slice(0, 40) || "page");
  return { status: "saved" };
}
