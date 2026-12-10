import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { DISCLAIMER, PRODUCT_NAME, categoryLabel } from "./catalog";
import { countryName, parseCountry } from "./countries";
import { shortHash } from "./queries";
import type { PartResult, ScreenResponse, Status } from "./types";

const PAGE_W = 792;
const PAGE_H = 612;
const MARGIN = 36;

const SHORT: Record<Status, string> = {
  not_compliant: "NC",
  unknown: "UNK",
  compliant: "OK",
  not_applicable: "n/a",
  exempt: "EXM",
  listed: "LIST",
};

function safe(text: string): string {
  return text.replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const words = safe(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

export async function buildScreeningPdf(
  report: ScreenResponse,
  meta: { droneModel?: string; configuration?: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${PRODUCT_NAME} screening result`);
  doc.setAuthor(PRODUCT_NAME);
  doc.setSubject("Screening result, not a certification and not legal advice");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages: PDFPage[] = [];
  let page = doc.addPage([PAGE_W, PAGE_H]);
  pages.push(page);
  let y = PAGE_H - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    pages.push(page);
    y = PAGE_H - MARGIN;
  };
  const ensure = (height: number) => {
    if (y - height < MARGIN + 28) newPage();
  };
  const draw = (text: string, size: number, face = font, color = rgb(0.1, 0.12, 0.11)) => {
    const lines = wrap(text, face, size, PAGE_W - MARGIN * 2);
    for (const line of lines) {
      ensure(size + 3);
      page.drawText(line, { x: MARGIN, y: y - size, size, font: face, color });
      y -= size + 3;
    }
  };

  draw(PRODUCT_NAME, 18, bold);
  draw("Screening result. Not a certification and not legal advice.", 12, bold, rgb(0.55, 0.22, 0.12));
  y -= 4;
  draw(DISCLAIMER, 9);
  y -= 6;
  draw(`Aircraft: ${meta.droneModel?.trim() || "Not stated"}`, 10, bold);
  draw(`Configuration: ${meta.configuration?.trim() || "Not stated"}`, 10);
  draw(`Screening date: ${report.asOf}. Generated: ${report.screenedAt}.`, 10);
  y -= 6;
  draw("List snapshots used", 12, bold);
  if (report.lists.length === 0) draw("No list snapshots were loaded.", 9);
  for (const list of report.lists) {
    draw(`${list.sourceName}: ${list.asOf}, sha256 ${shortHash(list.contentHash)}, ${list.rowCount.toLocaleString("en-US")} rows. ${list.url}`, 8);
  }
  const missing = ["DCMA Blue List", "Blue UAS Framework", "Green UAS"].filter(
    (name) => !report.lists.some((list) => list.sourceName.includes(name.replace("DCMA ", ""))),
  );
  if (missing.length) {
    draw(`Not loaded, so those checks are unknown: ${missing.join("; ")}. No entries were invented.`, 8);
  }
  y -= 6;
  draw("Rules", 12, bold);
  for (const rule of report.rules) {
    draw(`${rule.name} (${rule.citation}). Version ${rule.version}. Source date ${rule.sourceDate}. ${rule.sourceUrl}`, 8);
  }
  y -= 6;
  draw(
    `Summary of ${report.summary.total} parts: ${report.summary.notCompliant} with a not-compliant prohibition, ${report.summary.unknown} with an unresolved prohibition, ${report.summary.noProhibitionFlagged} with no prohibition flagged, ${report.summary.review} flagged for name review, ${report.summary.exempt} with an FCC exemption. Counts use NDAA, ASDA, and FCC only. A missing Blue List does not, by itself, put a part in the unknown bucket.`,
    9,
  );
  y -= 8;
  draw("Legend: NC not compliant, UNK unknown, OK compliant on the facts given, n/a not applicable, EXM exemption applies, LIST listed on that program. Listed does not clear the finished aircraft.", 8);

  const cols = [28, 110, 150, 120, 70, 42, 42, 42, 42, 52, 46];
  const headers = ["#", "Manufacturer", "Part", "Category", "Origin", "NDAA", "ASDA", "FCC", "Blue", "Frame.", "Green"];
  const drawRow = (cells: string[], face: PDFFont) => {
    ensure(14);
    let x = MARGIN;
    cells.forEach((cell, i) => {
      const width = cols[i] ?? 40;
      const clipped = clip(cell, face, 8, width - 4);
      page.drawText(clipped, { x, y: y - 8, size: 8, font: face, color: rgb(0.1, 0.12, 0.11) });
      x += width;
    });
    y -= 12;
  };
  y -= 8;
  drawRow(headers, bold);
  report.results.forEach((part, index) => {
    drawRow(
      [
        String(index + 1),
        part.input.manufacturer || "",
        part.input.partName || part.input.partNumber || "",
        categoryLabel(part.input.category),
        origin(part),
        code(part, "ndaa"),
        code(part, "asda"),
        code(part, "fcc_covered"),
        code(part, "blue_list"),
        code(part, "blue_framework"),
        code(part, "green_uas"),
      ],
      font,
    );
  });

  y -= 10;
  draw("Open questions and rows that need a person", 12, bold);
  const interesting = report.results.filter((part) =>
    part.results.some((hit) => hit.status === "not_compliant" || hit.status === "unknown" || hit.review || hit.pending),
  );
  if (interesting.length === 0) draw("No prohibition was flagged and no list check returned unknown.", 9);
  interesting.forEach((part, index) => {
    const title = `${index + 1}. ${part.input.manufacturer || "Unknown maker"} ${part.input.partName || part.input.partNumber || ""}`.trim();
    draw(title, 10, bold);
    for (const hit of part.results) {
      if (hit.status === "not_applicable" && !hit.pending && !hit.review) continue;
      draw(`${hit.label} | ${hit.ruleName}. ${hit.reason}`, 8);
      if (hit.pending) draw(`On ${hit.pending.effectiveOn} the stored map would say ${hit.pending.label}. ${hit.pending.reason}`, 8);
      for (const candidate of hit.reviewCandidates) draw(`Review: ${candidate.name}. ${candidate.detail}`, 8);
    }
    if (part.alternatives.length) {
      draw(
        `Loaded alternatives in this category: ${part.alternatives.map((item) => `${item.manufacturer} ${item.productName} (${item.listName})`).join("; ")}`,
        8,
      );
    } else {
      draw(part.alternativesNote, 8);
    }
    y -= 4;
  });

  y -= 8;
  draw("Uploads are not kept. This file is the record of the screening session that produced it. Re-run the screen after list snapshots change.", 8);

  pages.forEach((item, index) => {
    item.drawText(safe(`${PRODUCT_NAME}  ·  Screening result, not a certification  ·  Page ${index + 1} of ${pages.length}`), {
      x: MARGIN,
      y: 18,
      size: 8,
      font,
      color: rgb(0.35, 0.32, 0.28),
    });
  });
  return doc.save();
}

function clip(text: string, font: PDFFont, size: number, width: number): string {
  const clean = safe(text).replace(/\s+/g, " ");
  if (font.widthOfTextAtSize(clean, size) <= width) return clean;
  let out = clean;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > width) out = out.slice(0, -1);
  return `${out}...`;
}

function code(part: PartResult, slug: string): string {
  const hit = part.results.find((item) => item.ruleSlug === slug);
  if (!hit) return "";
  return SHORT[hit.status];
}

function origin(part: PartResult): string {
  const parsed = parseCountry(part.input.countryOfOrigin);
  if (!part.input.countryOfOrigin) return "";
  if (parsed.code) return parsed.code;
  return part.input.countryOfOrigin;
}
