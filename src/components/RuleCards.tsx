import StatusBadge from "./StatusBadge";
import type { PartResult } from "@/lib/types";

function shortHash(hash: string): string {
  return hash.slice(0, 12);
}

export default function RuleCards({ part }: { part: PartResult }) {
  return (
    <div>
      {part.results.map((hit) => (
        <article className="rule" key={hit.ruleSlug}>
          <div>
            <StatusBadge status={hit.status} label={hit.label} />
            {hit.review ? <div className="review-chip">Review the name match</div> : null}
          </div>
          <div>
            <h3>{hit.ruleName}</h3>
            <p className="meta">
              {hit.citation}. Rule version {hit.version}, source date {hit.sourceDate}.{" "}
              <a href={hit.sourceUrl}>{hit.sourceUrl}</a>
            </p>
            {hit.snapshots.map((snapshot) => (
              <p className="meta" key={snapshot.sourceSlug}>
                {snapshot.sourceName} snapshot {snapshot.asOf}, sha256 {shortHash(snapshot.contentHash)},{" "}
                {snapshot.rowCount.toLocaleString("en-US")} rows.
              </p>
            ))}
            <p className="reason">{hit.reason}</p>
            {hit.pending ? (
              <div className="pending">
                <strong>On {hit.pending.effectiveOn}:</strong> {hit.pending.label}. {hit.pending.reason}
              </div>
            ) : null}
            {hit.reviewCandidates.length > 0 ? (
              <ul className="candidates">
                {hit.reviewCandidates.map((candidate) => (
                  <li key={`${candidate.name}-${candidate.detail}`}>
                    <strong>{candidate.name}.</strong> {candidate.detail}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </article>
      ))}
      <p className="small">{part.alternativesNote}</p>
      {part.alternatives.length > 0 ? (
        <ul>
          {part.alternatives.map((item) => (
            <li key={`${item.listSlug}-${item.manufacturer}-${item.productName}`}>
              {item.manufacturer} {item.productName} {item.partNumber} ({item.listName}, {item.asOf})
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
