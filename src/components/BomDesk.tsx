"use client";

import { useMemo, useState } from "react";
import { CATEGORIES, categoryLabel } from "@/lib/catalog";
import { applyColumnMap, distinctCategoryValues, suggestCategory, suggestColumnMap, type ColumnKey } from "@/lib/bom-map";
import type { PartInput, ScreenResponse, Status } from "@/lib/types";
import StatusBadge from "./StatusBadge";

type Phase = "edit" | "map" | "categories";

const FIELDS: Array<{ key: ColumnKey; label: string }> = [
  { key: "ignore", label: "Ignore" },
  { key: "manufacturer", label: "Manufacturer" },
  { key: "partName", label: "Part name" },
  { key: "partNumber", label: "Part number" },
  { key: "category", label: "Category" },
  { key: "countryOfOrigin", label: "Country of origin" },
  { key: "supplier", label: "Supplier" },
];

function prohibition(part: ScreenResponse["results"][number]): Status | "clear" {
  const hits = part.results.filter((hit) => ["ndaa", "asda", "fcc_covered"].includes(hit.ruleSlug));
  if (hits.some((hit) => hit.status === "not_compliant")) return "not_compliant";
  if (hits.some((hit) => hit.status === "unknown")) return "unknown";
  return "clear";
}

export default function BomDesk() {
  const [phase, setPhase] = useState<Phase>("edit");
  const [droneModel, setDroneModel] = useState("");
  const [configuration, setConfiguration] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<string[][]>([]);
  const [columnMap, setColumnMap] = useState<ColumnKey[]>([]);
  const [categoryMap, setCategoryMap] = useState<Record<string, string>>({});
  const [lines, setLines] = useState<PartInput[]>([]);
  const [draft, setDraft] = useState<PartInput>({ category: "flight_controller" });
  const [response, setResponse] = useState<ScreenResponse | null>(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError("");
    setResponse(null);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/parse", { method: "POST", body });
    const payload = (await res.json()) as { headers?: string[]; rows?: string[][]; error?: string };
    if (!res.ok || !payload.headers || !payload.rows) {
      setError(payload.error || "Could not read that file.");
      return;
    }
    setHeaders(payload.headers);
    setMatrix(payload.rows);
    setColumnMap(suggestColumnMap(payload.headers));
    setPhase("map");
  }

  function confirmColumns() {
    const categoryIndex = columnMap.findIndex((field) => field === "category");
    const values = distinctCategoryValues(matrix, categoryIndex);
    if (values.length === 0) {
      setLines(applyColumnMap(matrix, headers, columnMap, {}));
      setPhase("edit");
      return;
    }
    const next: Record<string, string> = {};
    for (const value of values) next[value] = suggestCategory(value) ?? "other";
    setCategoryMap(next);
    setPhase("categories");
  }

  function confirmCategories() {
    setLines(applyColumnMap(matrix, headers, columnMap, categoryMap));
    setPhase("edit");
  }

  function addManual() {
    if (!draft.manufacturer && !draft.partName && !draft.partNumber) {
      setError("Enter a manufacturer, part name, or part number.");
      return;
    }
    setLines((current) => [...current, draft]);
    setDraft({ category: draft.category || "other" });
    setError("");
  }

  async function screen() {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/screen", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ parts: lines }),
      });
      const body = (await res.json()) as ScreenResponse & { error?: string };
      if (!res.ok) setError(body.error || "Screening failed.");
      else setResponse(body);
    } catch {
      setError("Could not reach the local server.");
    } finally {
      setPending(false);
    }
  }

  async function downloadPdf() {
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ droneModel, configuration, parts: lines }),
      });
      if (!res.ok) {
        const body = (await res.json()) as { error?: string };
        setError(body.error || "PDF failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
    } catch {
      setError("Could not build the PDF.");
    } finally {
      setPending(false);
    }
  }

  const visible = useMemo(() => {
    if (!response) return [];
    return response.results.filter((part, index) => {
      const text = `${part.input.manufacturer ?? ""} ${part.input.partName ?? ""} ${part.input.partNumber ?? ""}`.toLowerCase();
      if (query && !text.includes(query.toLowerCase())) return false;
      const worst = prohibition(part);
      if (filter === "review") return part.review;
      if (filter === "not_compliant" || filter === "unknown") return worst === filter;
      if (filter === "clear") return worst === "clear";
      if (filter === "exempt") return part.results.some((hit) => hit.status === "exempt");
      return true || index === 0;
    });
  }, [response, filter, query]);

  return (
    <div>
      <section className="card">
        <h2>Aircraft</h2>
        <p className="small">These labels go on the PDF only. The bill of materials is screened in memory and is not saved.</p>
        <div className="grid-2">
          <div>
            <label htmlFor="model">Drone model</label>
            <input id="model" value={droneModel} onChange={(event) => setDroneModel(event.target.value)} />
          </div>
          <div>
            <label htmlFor="config">Configuration</label>
            <input id="config" value={configuration} onChange={(event) => setConfiguration(event.target.value)} />
          </div>
        </div>
      </section>

      {phase === "map" ? (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Match columns</h2>
          <p className="small">The file was read in memory and was not saved. Map each column, then continue.</p>
          <div className="table-wrap">
            <table className="map-table">
              <thead>
                <tr>
                  {headers.map((header, index) => (
                    <th key={`${header}-${index}`}>
                      {header || `Column ${index + 1}`}
                      <select
                        aria-label={`Map ${header || `column ${index + 1}`}`}
                        value={columnMap[index]}
                        onChange={(event) => {
                          const next = [...columnMap];
                          next[index] = event.target.value as ColumnKey;
                          setColumnMap(next);
                        }}
                      >
                        {FIELDS.map((field) => (
                          <option key={field.key} value={field.key}>{field.label}</option>
                        ))}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.slice(0, 4).map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {headers.map((_, index) => (
                      <td key={index}>{row[index]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button type="button" onClick={confirmColumns}>Use this mapping</button>
            <button type="button" className="secondary" onClick={() => setPhase("edit")}>Cancel</button>
          </div>
        </section>
      ) : null}

      {phase === "categories" ? (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Match categories</h2>
          <p className="small">Suggestions are filled in where the label is obvious. Change anything that looks wrong. Unrecognized labels stay Other, which scores unknown rather than a pass.</p>
          {Object.entries(categoryMap).map(([value, slug]) => (
            <div key={value}>
              <label htmlFor={`cat-${value}`}>{value}</label>
              <select
                id={`cat-${value}`}
                value={slug}
                onChange={(event) => setCategoryMap((current) => ({ ...current, [value]: event.target.value }))}
              >
                {CATEGORIES.map((category) => (
                  <option key={category.slug} value={category.slug}>{category.label}</option>
                ))}
              </select>
            </div>
          ))}
          <div className="actions">
            <button type="button" onClick={confirmCategories}>Apply categories</button>
          </div>
        </section>
      ) : null}

      {phase === "edit" ? (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Parts</h2>
          <div className="actions">
            <label className="button secondary" style={{ cursor: "pointer" }}>
              Upload CSV or XLSX
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv"
                style={{ display: "none" }}
                onChange={(event) => void onFile(event.target.files?.[0])}
              />
            </label>
          </div>
          <h3 className="section-title" style={{ marginTop: 16 }}>Add a line</h3>
          <div className="grid-2">
            <div>
              <label htmlFor="mfr">Manufacturer</label>
              <input id="mfr" value={draft.manufacturer ?? ""} onChange={(event) => setDraft({ ...draft, manufacturer: event.target.value })} />
              <label htmlFor="pname">Part name</label>
              <input id="pname" value={draft.partName ?? ""} onChange={(event) => setDraft({ ...draft, partName: event.target.value })} />
              <label htmlFor="pnum">Part number</label>
              <input id="pnum" value={draft.partNumber ?? ""} onChange={(event) => setDraft({ ...draft, partNumber: event.target.value })} />
            </div>
            <div>
              <label htmlFor="pcat">Category</label>
              <select id="pcat" value={draft.category ?? "other"} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                {CATEGORIES.map((category) => (
                  <option key={category.slug} value={category.slug}>{category.label}</option>
                ))}
              </select>
              <label htmlFor="pcoo">Country of origin</label>
              <input id="pcoo" value={draft.countryOfOrigin ?? ""} onChange={(event) => setDraft({ ...draft, countryOfOrigin: event.target.value })} />
              <label className="check">
                <input type="checkbox" checked={Boolean(draft.buyAmerican)} onChange={(event) => setDraft({ ...draft, buyAmerican: event.target.checked })} />
                <span>Buy American attestation</span>
              </label>
            </div>
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={addManual}>Add line</button>
            <button type="button" onClick={() => void screen()} disabled={pending || lines.length === 0}>
              {pending ? "Screening" : `Screen ${lines.length} lines`}
            </button>
            <button type="button" className="secondary" onClick={() => void downloadPdf()} disabled={pending || lines.length === 0}>
              Download PDF
            </button>
            <button type="button" className="secondary" onClick={() => { setLines([]); setResponse(null); }}>Clear lines</button>
          </div>
          {lines.length > 0 ? (
            <div className="table-wrap preview">
              <table>
                <thead>
                  <tr>
                    <th>Manufacturer</th>
                    <th>Part</th>
                    <th>Number</th>
                    <th>Category</th>
                    <th>Origin</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => (
                    <tr key={`${line.manufacturer}-${line.partName}-${index}`}>
                      <td>{line.manufacturer}</td>
                      <td>{line.partName}</td>
                      <td className="mono">{line.partNumber}</td>
                      <td>{categoryLabel(line.category)}</td>
                      <td>{line.countryOfOrigin}</td>
                      <td>
                        <button type="button" className="secondary" onClick={() => setLines(lines.filter((_, i) => i !== index))}>Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="small">No lines yet. Upload a file or add one.</p>}
        </section>
      ) : null}

      {error ? <p className="error">{error}</p> : null}

      {response ? (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>Screening result</h2>
          <p className="small">{response.disclaimer} As of {response.asOf}.</p>
          <div className="summary">
            <button type="button" className={`chip ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
              <strong>{response.summary.total}</strong>Parts
            </button>
            <button type="button" className={`chip ${filter === "not_compliant" ? "active" : ""}`} onClick={() => setFilter("not_compliant")}>
              <strong>{response.summary.notCompliant}</strong>Not compliant
            </button>
            <button type="button" className={`chip ${filter === "unknown" ? "active" : ""}`} onClick={() => setFilter("unknown")}>
              <strong>{response.summary.unknown}</strong>Unknown
            </button>
            <button type="button" className={`chip ${filter === "clear" ? "active" : ""}`} onClick={() => setFilter("clear")}>
              <strong>{response.summary.noProhibitionFlagged}</strong>No prohibition flagged
            </button>
            <button type="button" className={`chip ${filter === "review" ? "active" : ""}`} onClick={() => setFilter("review")}>
              <strong>{response.summary.review}</strong>Name review
            </button>
          </div>
          <p className="small">
            Unknown here means NDAA, the American Security Drone Act, or the FCC foreign-production rule is unresolved. Blue List, Blue UAS Framework, and Green UAS stay unknown until you import a snapshot, and that alone does not put a part in the unknown count.
          </p>
          <div className="filters">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter text" aria-label="Filter parts" />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Part</th>
                  <th>NDAA</th>
                  <th>ASDA</th>
                  <th>FCC</th>
                  <th>Blue List</th>
                  <th>Framework</th>
                  <th>Green</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((part, index) => (
                  <tr key={`${index}-${part.input.manufacturer ?? ""}-${part.input.partName ?? ""}-${part.input.partNumber ?? ""}`} className={prohibition(part) === "not_compliant" ? "hit" : ""}>
                    <td>
                      <strong>{part.input.manufacturer || "Unknown maker"}</strong>
                      <div>{part.input.partName} <span className="mono">{part.input.partNumber}</span></div>
                      <div className="small">{categoryLabel(part.input.category)} {part.input.countryOfOrigin ? `· ${part.input.countryOfOrigin}` : ""}</div>
                      {part.review ? <div className="review-chip">Name needs review</div> : null}
                      <details>
                        <summary>Reasons</summary>
                        {part.results.map((hit) => (
                          <p key={hit.ruleSlug}><StatusBadge status={hit.status} label={hit.label} /> {hit.reason}</p>
                        ))}
                        <p className="small">{part.alternativesNote}</p>
                      </details>
                    </td>
                    {["ndaa", "asda", "fcc_covered", "blue_list", "blue_framework", "green_uas"].map((slug) => {
                      const hit = part.results.find((item) => item.ruleSlug === slug);
                      return (
                        <td key={slug}>
                          {hit ? <StatusBadge status={hit.status} label={hit.label} /> : null}
                          {hit?.pending ? <div className="small">On {hit.pending.effectiveOn}: {hit.pending.label}</div> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small">{visible.length} rows shown. List versions are in each reason and on the PDF.</p>
        </section>
      ) : null}
    </div>
  );
}
