// Question sources. The `source` column is free text ("NEET EG Unit-15 Q.12",
// "JEE MTG Halo Q.129", "NCERT Unit-14 Problem 9.3(b)"), a few hundred spellings
// in all. splitSource() reads one as a book plus a question number;
// sourceGroup() puts a question under one of the seven names the admin chooses
// questions by (NCERT, EXEMPLAR, NEET, AIIMS, JEE(Main), IIT, AHM).

export const NO_SOURCE = '(No source)'
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard']

// The book groups the questions; the number orders them (7.5 < 7.10, 72(a) < 72(b)).
export function splitSource(src) {
  const s = (src || '').trim()
  if (!s) return { book: NO_SOURCE, no: '' }
  const m = /^(.*?)[\s,·-]*Q\.?\s*(?:No\.?\s*)?([0-9][0-9A-Za-z.()\-/]*)\s*$/i.exec(s)
  return m && m[1] ? { book: m[1].trim(), no: m[2] } : { book: s, no: '' }
}

// The admin's own list. NCERT, Exemplar and AHM (with Aakash, Bansal) are known by
// their source. The rest are exams: the tag ("IIT-2005", "AIEEE 2007") says which
// one a question was asked in, also for a book that mixes exams (MTG); without a
// tag that names an exam, the source text decides.
const BOOKS = [
  ['EXEMPLAR', /exemplar/i],
  ['NCERT', /^ncert\b/i],
  ['AHM', /\b(ahm|aakash|bansal)\b/i],
]
const EXAMS = [
  ['NEET', /\b(neet|aipmt)\b/i],
  ['AIIMS', /\b(aiims|jipmer)\b/i],
  ['JEE(Main)', /\b(jee\s*\(?\s*main|aieee)\b/i],
  ['IIT', /\b(iit|jee\s*\(?\s*adv)/i],
]
const OTHER = 'Others'
const find = (list, text) => list.find(([, re]) => re.test(text || ''))?.[0]

/** The group of a question, from its `source` and `question_tag`. */
export const sourceGroup = q =>
  find(BOOKS, q.source) || find(EXAMS, q.question_tag) || find(EXAMS, q.source) || find(BOOKS, q.question_tag) || OTHER

/** What each group takes in, for hints on screen. */
export const GROUP_NOTES = { NEET: 'includes AIPMT', AIIMS: 'includes JIPMER', 'JEE(Main)': 'includes AIEEE', IIT: 'IIT-JEE and JEE Advanced' }

const RANK = new Map(['NCERT', 'EXEMPLAR', ...EXAMS.map(g => g[0]), 'AHM', OTHER].map((g, i) => [g, i]))
export const byGroupOrder = (a, b) => (RANK.get(a) ?? 99) - (RANK.get(b) ?? 99)
