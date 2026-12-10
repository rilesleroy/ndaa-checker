"use client";

import { useState } from "react";

export default function SignupForm({ source }: { source: string }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, source }),
      });
      const body = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) setError(body.error || "Could not save that email.");
      else {
        setMessage(body.message || "Saved.");
        setEmail("");
      }
    } catch {
      setError("Could not reach the local server.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor={`email-${source}`}>Email for list-change updates</label>
      <input
        id={`email-${source}`}
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="you@workshop.test"
        required
      />
      <p className="small">Stored in the local database only. This build does not send email.</p>
      <div className="actions">
        <button type="submit" disabled={pending}>{pending ? "Saving" : "Sign up"}</button>
      </div>
      {message ? <p className="ok-note">{message}</p> : null}
      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}
