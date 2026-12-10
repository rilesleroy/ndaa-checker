import { getDb } from "@/lib/db";
import { screenParts } from "@/lib/screen";
import type { PartInput } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { parts?: PartInput[]; asOf?: string };
  try {
    body = (await request.json()) as { parts?: PartInput[]; asOf?: string };
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parts = body.parts ?? [];
  if (!Array.isArray(parts) || parts.length === 0) {
    return Response.json({ error: "Add at least one part." }, { status: 400 });
  }
  if (parts.length > 500) {
    return Response.json({ error: "Screen at most 500 lines at a time." }, { status: 400 });
  }
  try {
    const asOf = body.asOf || new Date().toISOString().slice(0, 10);
    return Response.json(screenParts(getDb(), parts, asOf));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Screening failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
