import { getDb } from "@/lib/db";
import { addSignup } from "@/lib/signup";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: { email?: string; source?: string };
  try {
    body = (await request.json()) as { email?: string; source?: string };
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  try {
    const result = addSignup(getDb(), body.email ?? "", body.source ?? "page");
    if (result.status === "invalid") return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    if (result.status === "exists") {
      return Response.json({ message: "That email is already stored locally. No email was sent." });
    }
    return Response.json({ message: "Saved locally. No email was sent." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save.";
    return Response.json({ error: message }, { status: 500 });
  }
}
