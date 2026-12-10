import BomDesk from "@/components/BomDesk";

export default function BomPage() {
  return (
    <>
      <h1 className="section-title" style={{ fontSize: 34 }}>Bill of materials</h1>
      <p>
        Upload a CSV or Excel file, map the columns, and screen every line. You can also type lines in. The file is parsed in memory and is not written to the database. The PDF is produced on the server with pdf-lib.
      </p>
      <BomDesk />
    </>
  );
}
