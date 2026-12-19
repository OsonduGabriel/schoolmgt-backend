import { TermDetail } from "../models/index.js";

const shape = (record, term, session) => ({
  term,
  session,
  issuedAt: record?.issuedAt ?? null,
  issuedOn: record?.issuedOn ?? null,
  resumesOn: record?.resumesOn ?? null,
});

// What the admin entered for this term and session (nulls when nothing is saved yet)
export async function getTermDetail(term, session) {
  const record = await TermDetail.findOne({ where: { term, session } });
  return shape(record, term, session);
}

const clean = (v) => (v === undefined ? undefined : v === null || String(v).trim() === "" ? null : String(v).trim());

// Creates or updates. A field that is left out is not changed; null or an empty text clears it.
export async function saveTermDetail({ term, session, issuedAt, issuedOn, resumesOn }) {
  const values = { issuedAt: clean(issuedAt), issuedOn: clean(issuedOn), resumesOn: clean(resumesOn) };
  for (const key of Object.keys(values)) if (values[key] === undefined) delete values[key];

  let record = await TermDetail.findOne({ where: { term, session } });
  if (record) await record.update(values);
  else record = await TermDetail.create({ term, session, ...values });
  return shape(record, term, session);
}
