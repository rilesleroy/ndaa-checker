import type { Status } from "@/lib/types";

export default function StatusBadge({ status, label }: { status: Status; label: string }) {
  return <span className={`badge ${status}`}>{label}</span>;
}
