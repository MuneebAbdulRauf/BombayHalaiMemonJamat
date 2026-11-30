export type DemoMember = {
  id: string;
  member_number: string;
  given_name: string;
  family_name: string;
  gender: string | null;
  date_of_birth: string | null;
  date_of_death: string | null;
  city: string | null;
};

export type DemoRelationship = {
  parent_member_id: string;
  child_member_id: string;
  relationship_type: "father" | "mother" | "parent";
};

export const demoMembers: DemoMember[] = [
  { id: "demo-001", member_number: "DEMO-000001", given_name: "Farah", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-002", member_number: "DEMO-000002", given_name: "Noman", family_name: "Demo", gender: "male", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-003", member_number: "DEMO-000003", given_name: "Amina", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-004", member_number: "DEMO-000004", given_name: "Omar", family_name: "Demo", gender: "male", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-005", member_number: "DEMO-000005", given_name: "Zara", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-010", member_number: "DEMO-000010", given_name: "Javed", family_name: "Demo", gender: "male", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-011", member_number: "DEMO-000011", given_name: "Safia", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-012", member_number: "DEMO-000012", given_name: "Tariq", family_name: "Demo", gender: "male", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-013", member_number: "DEMO-000013", given_name: "Noor", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-014", member_number: "DEMO-000014", given_name: "Yunus", family_name: "Demo", gender: "male", date_of_birth: null, date_of_death: null, city: null },
  { id: "demo-015", member_number: "DEMO-000015", given_name: "Rida", family_name: "Demo", gender: "female", date_of_birth: null, date_of_death: null, city: null },
];

export const demoRelationships: DemoRelationship[] = [
  { parent_member_id: "demo-012", child_member_id: "demo-010", relationship_type: "father" },
  { parent_member_id: "demo-013", child_member_id: "demo-010", relationship_type: "mother" },
  { parent_member_id: "demo-014", child_member_id: "demo-011", relationship_type: "father" },
  { parent_member_id: "demo-015", child_member_id: "demo-011", relationship_type: "mother" },
  { parent_member_id: "demo-010", child_member_id: "demo-001", relationship_type: "father" },
  { parent_member_id: "demo-011", child_member_id: "demo-001", relationship_type: "mother" },
  { parent_member_id: "demo-010", child_member_id: "demo-002", relationship_type: "father" },
  { parent_member_id: "demo-011", child_member_id: "demo-002", relationship_type: "mother" },
  { parent_member_id: "demo-001", child_member_id: "demo-003", relationship_type: "mother" },
  { parent_member_id: "demo-001", child_member_id: "demo-004", relationship_type: "mother" },
  { parent_member_id: "demo-002", child_member_id: "demo-005", relationship_type: "father" },
];
