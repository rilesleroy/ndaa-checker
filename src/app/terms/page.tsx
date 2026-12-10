export default function TermsPage() {
  return (
    <article className="prose">
      <h1>Terms and disclaimer</h1>
      <p>
        NDAA Checker produces a screening result from the facts you type and from the list snapshots loaded on this machine. It is not a certification, not a listing decision, and not legal advice. It is not a determination by the Defense Contract Management Agency, the Federal Communications Commission, the Federal Acquisition Security Council, or any other agency.
      </p>
      <p>
        A result of compliant means a specific prohibition was not triggered by the facts given. A result of listed means the part matched a row on a list you loaded. Neither one clears a finished aircraft. Official programs still run through their own assessors.
      </p>
      <p>
        Unknown is the result when a fact is missing, a category is outside the text loaded for that rule, or a name is only a close spelling. Close spellings are flagged for a person to review. They are never treated as a listing, a covered-entity match, or a pass.
      </p>
      <p>
        The American Security Drone Act covered-entity definition is broader than the Consolidated Screening List. This tool only has that list for category (A). Categories (B) through (E), including subsidiaries and affiliates, are not fully loaded, so a miss is not a clearance. Sub-tier origin inside a module is not traced. Many honest parts will stay unknown.
      </p>
      <p>
        The FCC Covered List entry for uncrewed aircraft, as updated by DA 26-761, is a foreign-production category with exemptions. It is not screened here as a list of banned companies. Exemptions for Blue UAS and Buy American domestic end products run until January 1, 2028, on the text loaded here. Conditional approvals continue only while the applicant follows its onshoring plan. This tool cannot verify that plan. A Buy American checkbox is your attestation, not a check of 48 CFR § 25.101.
      </p>
      <p>
        The FASC associated-elements list, FR Doc. 2026-24845, is effective January 7, 2027. Motors, electronic speed controllers, batteries, docking stations, and mission software are marked with that date. Before then, the tool does not treat those categories as in force.
      </p>
      <p>
        You are responsible for the country of origin, the category, and the files you import. Dates and citations are recorded with each rule version so you can read the source. Rules change. Reload snapshots before you rely on a result.
      </p>
    </article>
  );
}
