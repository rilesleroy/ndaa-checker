# NDAA Checker

A local screening desk for small drone builders. Enter one part, or a bill of materials, and see how each loaded US rule treats it. The result is a screening aid. It is not a certification, not legal advice, and not a decision by DCMA, the FCC, the FASC, or any other agency.

Saved projects and user accounts are not in this version. Uploaded bills of materials are not stored.

## Run locally

The app is Next.js. Data lives in SQLite (`data/ndaa-checker.sqlite`), not Postgres. SQLite keeps setup to one command and needs no database server. The schema is ordinary SQL if you later move it.

```bash
npm install
npm run setup
npm run dev
```

Open http://localhost:3000.

`npm run setup` is safe to repeat. It loads rule versions and skips a list file whose content hash is already stored. `npm run dev` runs setup first.

```bash
npm test
npm run typecheck
```

Tests use `data/test.sqlite`, not the database the dev server reads.

## What you can do

- **Lookup.** Manufacturer, part name, or part number. No email. Each rule returns a status, a reason, the source link, and the rule version and list snapshot (date and sha256 prefix).
- **Bill of materials.** CSV or XLSX, plus lines you type. Column mapping, then category mapping. Results table with filters and counts. The file is parsed in memory and is not written to the database.
- **PDF.** Built on the server with pdf-lib. Labeled as a screening result, not a certification.
- **Email signup.** Stored in the local `signups` table. No email is sent.

`examples/sample-bom.csv` is a messy sample you can upload.

## Screenshots

Lookup page before a part is entered.

![Lookup page](docs/screenshots/home.png)

Single-part lookup for a Holybro Kakute H7 flight controller, country of origin CN, with a status for each rule.

![Single-part lookup result](docs/screenshots/lookup-result.png)

Column mapping after a CSV upload. The file is not saved.

![Bill of materials column mapping](docs/screenshots/bom-columns.png)

Category mapping before the bill of materials is screened.

![Bill of materials category mapping](docs/screenshots/bom-categories.png)

Bill of materials results, with counts and filters.

![Bill of materials results](docs/screenshots/bom-results.png)

First page of the generated PDF. It is labeled as a screening result, not a certification.

![PDF screening sheet, page 1](docs/screenshots/pdf-screening-sheet.png)

## Status words

| Status | Meaning |
| --- | --- |
| Not compliant | The rule's prohibition is triggered by the facts given and the loaded lists. |
| Unknown | A needed fact is missing, the loaded text does not define the category, or the name is only close. |
| Compliant | On the facts given, that prohibition is not triggered. Not a clearance of the aircraft. |
| Listed on Blue List (or Framework, or Green UAS) | The part matched a row on a snapshot you imported. The finished aircraft is not cleared. |
| Exemption applies | An FCC Covered List exemption in the loaded text applies. Buy American is your attestation. Conditional approvals are not verified against the onshoring plan. |
| Not applicable | That rule's category list does not cover this part. |

Close spellings are flagged for review. They never count as a listing, a covered-entity match, or a pass.

## Lists that are loaded

| List | In this build |
| --- | --- |
| Consolidated Screening List | Seed snapshot dated **2026-12-09**, file `data/snapshots/csl/2026-12-09/consolidated.csv`. Used as category (A) of the American Security Drone Act covered-foreign-entity definition. It is not the full FASC list. |
| FCC conditional approvals | UAS rows from **DA 26-761** Appendix B (July 21, 2026). Routers are omitted. |
| FCC named producers | Producer entries from DA 26-761 Appendix A for telecommunications equipment. Purpose-limited video and cybersecurity entries are not automatic fails. |
| DCMA Blue List | Not loaded. No known bulk download. Results stay **unknown** until you import a file. |
| Blue UAS Framework | Not loaded. Same rule. |
| Green UAS | Not loaded. The program is HTML, and this tool does not scrape it. |

Nothing is invented to fill an empty list.

Refresh the screening list from trade.gov:

```bash
npm run ingest-csl -- --url https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv --as-of YYYY-MM-DD
```

Or point `--file` at a CSV you already have. A new content hash is stored as another snapshot. Screening uses the newest snapshot on or before the screening date.

Import a list you obtained yourself:

```bash
npm run import-list -- --source blue_list --file ./blue.csv --as-of YYYY-MM-DD
```

`--source` is `blue_list`, `blue_framework`, or `green_uas`. Columns: `manufacturer`, `product_name`, `part_number`, `category`, `country`. Use category slugs such as `flight_controller` or `complete_uas`.

## How the rules are applied

Rules are rows in SQLite, version `2026-12-10`, each with its own category map. The maps are not shared, because the statutes do not name the same parts.

- **NDAA FY2020 §848 and FY2023 §817.** Covered country is China, plus Russia, Iran, and North Korea from December 23, 2022. Flight controllers, radios, data links, cameras, gimbals, ground control, and operating software use the stated country. Data storage and network connectivity stay unknown, because the statute asks where the storage or network is located or who administers it. Motors, batteries, ESCs, and airframes are not in this component list.
- **American Security Drone Act.** Federal-funds and operation prohibitions are dated from December 22, 2025. A not-compliant result requires an exact Consolidated Screening List match. A miss is unknown, not a pass. The FASC interim rule (FR Doc. 2026-24845, published December 8, 2026) names motors, ESCs, batteries, battery management, docking stations, GNSS, mission software, and network software effective **January 7, 2027**. Before that date those categories are not treated as in force. The result shows what the stored map would say on the effective date.
- **FCC Covered List.** Since December 22, 2025 this is a category for uncrewed aircraft and critical components **produced in a foreign country**, with the exemptions in DA 26-761. It is not screened as a list of banned companies. A foreign-made flight controller, radio, data link, communications system, or complete aircraft with no loaded exemption is not compliant. Unknown country of origin stays unknown. The notice text loaded here does not define every "critical component," so cameras, motors, batteries, and similar categories stay unknown instead of being guessed. Blue UAS and Buy American exemptions in that notice run until January 1, 2028.

Hong Kong and Macau are not coded as China or as not-China for the NDAA test.

## Tests

`data/gold/parts.json` is a gold set of stated inputs and expected statuses. Countries in that file are test inputs, not a factory finding. `npm test` runs that set plus checks for fuzzy matches, the FASC effective date, manual Blue List import, the PDF disclaimer, and signup storage. The Blue List fixture under `tests/fixtures/` is not an official list and is not loaded by setup.

## Limits

- No sub-tier trace. A module can pass on the facts you typed and still contain a covered part you did not list.
- ASDA categories (B) through (E), including subsidiaries, are not a dataset here.
- Blue List, Framework, and Green UAS stay unknown until you import them. There is no scraper.
- Conditional-approval exemptions assume the onshoring condition still holds. It is not checked.
- A Buy American checkbox is an attestation, not a test of 48 CFR § 25.101.
- Supplier is not screened as the manufacturer.
- This build does not deploy, send mail, or create accounts.
