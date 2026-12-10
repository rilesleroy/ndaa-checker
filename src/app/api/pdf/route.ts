import { getDb } from "@/lib/db";
import { buildScreeningPdf } from "@/lib/pdf";
import { screenParts } from "@/lib/screen";
import type { PartInput } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { parts?: PartInput[]; asOf?: string; droneModel?: string; configuration?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parts = body.parts ?? [];
  if (!Array.isArray(parts) || parts.length === 0 || parts.length > 500) {
    return Response.json({ error: "Provide 1 to 500 parts." }, { status: 400 });
  }
  try {
    const asOf = body.asOf || new Date().toISOString().slice(0, 10);
    const report = screenParts(getDb(), parts, asOf);
    const pdf = await buildScreeningPdf(report, {
      droneModel: body.droneModel,
      configuration: body.configuration,
    });
    return new Response(Buffer.from(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": "inline; filename=\"ndaa-checker-screening.pdf\"",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "PDF failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}
