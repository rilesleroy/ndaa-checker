export default function PrivacyPage() {
  return (
    <article className="prose">
      <h1>Privacy</h1>
      <p>
        NDAA Checker is a local screening desk in this version. It is not an account system, and it is not connected to a mailing service.
      </p>
      <h2>Bills of materials</h2>
      <p>
        CSV and Excel uploads are parsed in memory to read headers and rows. They are not written to disk and they are not inserted into the database. A screen request sends the mapped lines to the local server, which returns results and discards the lines. The PDF is built from that request and is not stored on the server.
      </p>
      <p>
        Do not upload a bill of materials you are not willing to send to the process running this app. On your own machine, that process is local. This build does not add analytics.
      </p>
      <h2>Email signups</h2>
      <p>
        If you submit an email, it is stored in the local SQLite file with the time and the page it came from. No message is sent. To remove signups, delete rows from the signups table in data/ndaa-checker.sqlite, or delete that file and run npm run setup again. Setup reloads lists. It also recreates the database only when the schema version changes, which clears signups.
      </p>
      <h2>List data</h2>
      <p>
        The Consolidated Screening List snapshot shipped with this project is a public US government file. It contains names of companies and individuals published on sanctions and export lists. The app uses it to match manufacturer names. It does not add your parts to that list.
      </p>
    </article>
  );
}
