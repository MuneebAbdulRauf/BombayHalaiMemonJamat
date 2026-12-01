import type { Member, Relationship } from "./family-tree";

export type DemoMember = Member;
export type DemoRelationship = Relationship;

export const demoMembers: DemoMember[] = [
  { id: "demo-001", member_number: "DEMO-000001", given_name: "Farah", family_name: "Demo", gender: "female", date_of_birth: "1988-04-12", date_of_death: null, city: "Karachi" },
  { id: "demo-002", member_number: "DEMO-000002", given_name: "Noman", family_name: "Demo", gender: "male", date_of_birth: "1991-09-23", date_of_death: null, city: "Karachi" },
  { id: "demo-003", member_number: "DEMO-000003", given_name: "Amina", family_name: "Demo", gender: "female", date_of_birth: "2014-06-05", date_of_death: null, city: "Karachi" },
  { id: "demo-004", member_number: "DEMO-000004", given_name: "Omar", family_name: "Demo", gender: "male", date_of_birth: "2017-11-19", date_of_death: null, city: "Karachi" },
  { id: "demo-005", member_number: "DEMO-000005", given_name: "Zara", family_name: "Demo", gender: "female", date_of_birth: "2020-02-08", date_of_death: null, city: "Lahore" },
  { id: "demo-010", member_number: "DEMO-000010", given_name: "Javed", family_name: "Demo", gender: "male", date_of_birth: "1960-03-14", date_of_death: null, city: "Karachi" },
  { id: "demo-011", member_number: "DEMO-000011", given_name: "Safia", family_name: "Demo", gender: "female", date_of_birth: "1964-08-30", date_of_death: null, city: "Karachi" },
  { id: "demo-012", member_number: "DEMO-000012", given_name: "Tariq", family_name: "Demo", gender: "male", date_of_birth: "1934-01-10", date_of_death: "2008-12-03", city: "Bombay" },
  { id: "demo-013", member_number: "DEMO-000013", given_name: "Noor", family_name: "Demo", gender: "female", date_of_birth: "1939-07-22", date_of_death: "2015-05-11", city: "Bombay" },
  { id: "demo-014", member_number: "DEMO-000014", given_name: "Yunus", family_name: "Demo", gender: "male", date_of_birth: "1936-10-02", date_of_death: "2011-09-18", city: "Karachi" },
  { id: "demo-015", member_number: "DEMO-000015", given_name: "Rida", family_name: "Demo", gender: "female", date_of_birth: "1941-12-25", date_of_death: null, city: "Karachi" },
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
