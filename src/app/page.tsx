import LookupDesk from "@/components/LookupDesk";

export default function HomePage() {
  return (
    <>
      <h1 className="section-title" style={{ fontSize: 34 }}>Check one part</h1>
      <p>
        Enter a maker, a part name, or a part number. Each rule is scored separately as compliant, not compliant, unknown, listed, exempt, or not applicable. A Blue List hit says the part is listed. It does not clear the finished aircraft. Missing facts stay unknown.
      </p>
      <LookupDesk />
    </>
  );
}
