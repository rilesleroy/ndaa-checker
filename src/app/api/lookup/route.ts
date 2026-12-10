import { getDb } from "@/lib/db";
import { screenParts } from "@/lib/screen";
import type { PartInput } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: PartInput & { asOf?: string };
  try {
    body = (await request.json()) as PartInput & { asOf?: string };
  } catch {
    return Response.json({ error: "Send a JSON part." }, { status: 400 });
  }
  if (!body.manufacturer?.trim() && !body.partName?.trim() && !body.partNumber?.trim()) {
    return Response.json({ error: "Enter a manufacturer, part name, or part number." }, { status: 400 });
  }
  try {
    const asOf = body.asOf || new Date().toISOString().slice(0, 10);
    const result = screenParts(getDb(), [body], asOf);
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Screening failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
