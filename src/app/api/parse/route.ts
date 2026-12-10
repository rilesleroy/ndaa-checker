import * as XLSX from "xlsx";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a CSV or XLSX file." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return Response.json({ error: "File is larger than 5 MB." }, { status: 400 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const workbook = XLSX.read(bytes, { type: "buffer" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return Response.json({ error: "The file has no sheet." }, { status: 400 });
  const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(workbook.Sheets[sheetName]!, {
    header: 1,
    raw: false,
    defval: "",
  });
  const rows = matrix
    .map((row) => row.map((cell) => (cell == null ? "" : String(cell))))
    .filter((row) => row.some((cell) => cell.trim() !== ""));
  if (rows.length < 2) return Response.json({ error: "The file needs a header row and at least one part." }, { status: 400 });
  const [header, ...body] = rows;
  if (body.length > 2000) return Response.json({ error: "Screen at most 2000 lines." }, { status: 400 });
  return Response.json({ headers: header, rows: body });
}
