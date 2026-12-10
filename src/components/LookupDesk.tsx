"use client";

import { useState } from "react";
import { CATEGORIES } from "@/lib/catalog";
import type { PartInput, ScreenResponse } from "@/lib/types";
import RuleCards from "./RuleCards";

const empty: PartInput = { category: "flight_controller" };

export default function LookupDesk() {
  const [form, setForm] = useState<PartInput>(empty);
  const [response, setResponse] = useState<ScreenResponse | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function set<K extends keyof PartInput>(key: K, value: PartInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const res = await fetch("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const body = (await res.json()) as ScreenResponse & { error?: string };
      if (!res.ok) setError(body.error || "Lookup failed.");
      else setResponse(body);
    } catch {
      setError("Could not reach the local server.");
    } finally {
      setPending(false);
    }
  }

  const part = response?.results[0];
  const groups = [...new Set(CATEGORIES.map((category) => category.group))];

  return (
    <div className="grid-2">
      <form className="card" onSubmit={submit}>
        <h2>Single part</h2>
        <p className="small">No account. The lookup is not stored.</p>
        <label htmlFor="manufacturer">Manufacturer</label>
        <input id="manufacturer" value={form.manufacturer ?? ""} onChange={(event) => set("manufacturer", event.target.value)} />
        <label htmlFor="partName">Part name</label>
        <input id="partName" value={form.partName ?? ""} onChange={(event) => set("partName", event.target.value)} />
        <label htmlFor="partNumber">Part number</label>
        <input id="partNumber" value={form.partNumber ?? ""} onChange={(event) => set("partNumber", event.target.value)} />
        <label htmlFor="category">Category</label>
        <select id="category" value={form.category ?? "other"} onChange={(event) => set("category", event.target.value)}>
          {groups.map((group) => (
            <optgroup key={group} label={group}>
              {CATEGORIES.filter((category) => category.group === group).map((category) => (
                <option key={category.slug} value={category.slug}>{category.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <label htmlFor="country">Country of origin</label>
        <input id="country" value={form.countryOfOrigin ?? ""} onChange={(event) => set("countryOfOrigin", event.target.value)} placeholder="CN, US, Germany..." />
        <label htmlFor="supplier">Supplier, optional</label>
        <input id="supplier" value={form.supplier ?? ""} onChange={(event) => set("supplier", event.target.value)} />
        <label className="check">
          <input type="checkbox" checked={Boolean(form.buyAmerican)} onChange={(event) => set("buyAmerican", event.target.checked)} />
          <span>I attest this qualifies as a Buy American domestic end product. The tool does not verify that test.</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={form.programmableInterface === true}
            onChange={(event) => set("programmableInterface", event.target.checked ? true : null)}
          />
          <span>Camera or gimbal has writeable memory, programmable firmware, or a bi-directional interface.</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={Boolean(form.toyDrone)} onChange={(event) => set("toyDrone", event.target.checked)} />
          <span>This is a toy drone, as you define it. The National Security Determination’s definition is not checked.</span>
        </label>
        <div className="actions">
          <button type="submit" disabled={pending}>{pending ? "Screening" : "Screen part"}</button>
        </div>
        {error ? <p className="error">{error}</p> : null}
      </form>
      <section className="card">
        <h2>Result</h2>
        {!part ? <p>Enter a maker, a part name, or a part number. Each rule returns its own status, reason, source, and list version.</p> : null}
        {response ? (
          <p className="small">
            Screened as of {response.asOf}. {response.disclaimer}
          </p>
        ) : null}
        {part ? <RuleCards part={part} /> : null}
      </section>
    </div>
  );
}
