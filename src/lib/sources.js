// Question sources. The `source` column is free text ("NEET EG Unit-15 Q.12",
// "JEE MTG Halo Q.129", "NCERT Unit-14 Problem 9.3(b)"), a few hundred spellings
// in all. splitSource() reads one as a book plus a question number;
// sourceGroup() puts it under one of a handful of names an admin would use to
// choose questions by ("NEET / AIPMT", "AIIMS", "MTG", ...).

export const NO_SOURCE = '(No source)'
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard']

// The book groups the questions; the number orders them (7.5 < 7.10, 72(a) < 72(b)).
export function splitSource(src) {
  const s = (src || '').trim()
  if (!s) return { book: NO_SOURCE, no: '' }
  const m = /^(.*?)[\s,·-]*Q\.?\s*(?:No\.?\s*)?([0-9][0-9A-Za-z.()\-/]*)\s*$/i.exec(s)
  return m && m[1] ? { book: m[1].trim(), no: m[2] } : { book: s, no: '' }
}

// First match wins, so "NCERT Exemplar" is tried before "NCERT", and an exam
// name at the start ("AIIMS MTG Halo") before the book it was printed in.
const GROUPS = [
  ['NCERT Exemplar', /exemplar/i],
  ['NCERT', /^ncert\b/i],
  ['NEET / AIPMT', /^(re-?\s?)?(neet|aipmt)\b/i],
  ['AIIMS', /^aiims\b/i],
  ['JIPMER', /^jipmer\b/i],
  ['MTG', /\bmtg\b/i],
  ['JEE Main / AIEEE', /\b(jee|aieee|iit)\b/i],
  ['NTA Abhyas', /abhyas/i],
  ['Mathongo', /mathongo/i],
  ['Bansal', /bansal/i],
]
const OTHER = 'Other'

export function sourceGroup(src) {
  const s = (src || '').trim()
  if (!s) return NO_SOURCE
  return GROUPS.find(([, re]) => re.test(s))?.[0] || OTHER
}

const RANK = new Map([...GROUPS.map(g => g[0]), OTHER, NO_SOURCE].map((g, i) => [g, i]))
export const byGroupOrder = (a, b) => (RANK.get(a) ?? 99) - (RANK.get(b) ?? 99)
