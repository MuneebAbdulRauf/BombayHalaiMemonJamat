import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

const workbookPath = process.argv[2];
if (!workbookPath) {
  console.error("Usage: node scripts/import-members.mjs <workbook.xlsx>");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const normalize = (value) => String(value ?? "")
  .trim()
  .replace(/\s+/g, " ")
  .toLowerCase();

const workbook = XLSX.readFile(workbookPath);
const rows = [];

for (const sheetName of workbook.SheetNames) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) continue;

  for (const row of XLSX.utils.sheet_to_json(sheet, { defval: "" })) {
    const entries = Object.entries(row);
    const find = (patterns) => {
      const entry = entries.find(([header]) => {
        const normalizedHeader = normalize(header);
        return patterns.some((pattern) => normalizedHeader.includes(normalize(pattern)));
      });
      return entry ? String(entry[1] ?? "").trim() : "";
    };

    const memberNumber = find(["reg. no", "registration no", "membership no", "member no"]);
    if (!memberNumber) continue;

    const name = find(["name", "given name"]);
    const surname = find(["surname", "family name"]);
    const fatherName = find(["father's name", "father name", "grand father"]);
    const nativePlace = find(["native place", "city"]);

    const nameParts = name.split(/\s+/).filter(Boolean);
    const givenName = nameParts[0] || name;

    rows.push({
      member_number: memberNumber,
      given_name: givenName,
      family_name: surname || nameParts.slice(1).join(" ") || "Unknown",
      city: nativePlace || null,
      father_name: fatherName,
    });
  }
}

if (!rows.length) {
  console.error("No member rows found. Check the workbook headers.");
  process.exit(1);
}

const uniqueRows = new Map();
for (const row of rows) uniqueRows.set(row.member_number.toUpperCase(), row);
const members = [...uniqueRows.values()];

const { data: upserted, error: upsertError } = await supabase
  .from("members")
  .upsert(members.map(({ father_name, ...member }) => member), {
    onConflict: "member_number",
    ignoreDuplicates: false,
  })
  .select("id, member_number, given_name, family_name");

if (upsertError) {
  console.error("Member import failed:", upsertError.message);
  process.exit(1);
}

const byNumber = new Map(upserted.map((member) => [member.member_number.toUpperCase(), member]));
const byName = new Map();
for (const member of upserted) {
  const fullName = `${member.given_name} ${member.family_name}`;
  byName.set(normalize(fullName), member);
}

const relationshipRows = [];
const unmatched = [];
for (const source of members) {
  if (!source.father_name) continue;

  const child = byNumber.get(source.member_number.toUpperCase());
  const parent = byName.get(normalize(source.father_name));
  if (!child || !parent) {
    unmatched.push({ memberNumber: source.member_number, fatherName: source.father_name });
    continue;
  }

  relationshipRows.push({
    parent_member_id: parent.id,
    child_member_id: child.id,
    relationship_type: "father",
  });
}

if (relationshipRows.length) {
  const { error: relationshipError } = await supabase
    .from("family_relationships")
    .upsert(relationshipRows, { onConflict: "parent_member_id,child_member_id", ignoreDuplicates: false });
  if (relationshipError) {
    console.error("Relationship import failed:", relationshipError.message);
    process.exit(1);
  }
}

console.log(`Imported ${members.length} members.`);
console.log(`Created ${relationshipRows.length} father links.`);
if (unmatched.length) {
  console.log("Unmatched father names:");
  console.log(JSON.stringify(unmatched, null, 2));
}
