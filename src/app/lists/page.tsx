import { getDb } from "@/lib/db";
import { listSources, shortHash } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default function ListsPage() {
  let sources: ReturnType<typeof listSources> = [];
  let error = "";
  try {
    sources = listSources(getDb());
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "Database is not ready.";
  }
  return (
    <article className="prose">
      <h1>Lists and rule versions</h1>
      <p>
        Rules are stored as versioned rows with a source and a date. List snapshots keep a content hash so a past file can be identified. Blue List, Blue UAS Framework, and Green UAS have no known bulk download. If you have not imported a file, those checks are unknown. This tool does not invent entries and does not scrape sites that block automated access.
      </p>
      {error ? <p>{error}</p> : null}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>List</th>
              <th>How it is loaded</th>
              <th>Snapshot</th>
              <th>Rows</th>
              <th>sha256</th>
            </tr>
          </thead>
          <tbody>
            {sources.map((source) => (
              <tr key={source.slug}>
                <td>
                  <strong>{source.name}</strong>
                  <div className="small">{source.authority}</div>
                  <div className="small"><a href={source.url}>{source.url}</a></div>
                  <div className="small">{source.source_notes}</div>
                </td>
                <td>{source.ingest_mode}</td>
                <td>{source.as_of_date ?? "None loaded"}</td>
                <td>{source.row_count ?? "—"}</td>
                <td className="mono">{source.content_hash ? shortHash(source.content_hash) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Import a manual list</h2>
      <p>CSV columns: manufacturer, product_name, part_number, category, country. Category should be a slug such as flight_controller or complete_uas.</p>
      <p className="mono">npm run import-list -- --source blue_list --file ./blue.csv --as-of 2026-12-01</p>
      <p>Use blue_framework or green_uas the same way. Re-download the Consolidated Screening List with:</p>
      <p className="mono">npm run ingest-csl -- --url https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv --as-of YYYY-MM-DD</p>
    </article>
  );
}
