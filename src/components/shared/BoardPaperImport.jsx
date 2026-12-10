import { useState } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { Upload, X, CheckCircle2, AlertTriangle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { resolveCorrectOptionValue } from '../../lib/questionOptions'
import { GSEB_SUBJECT_LABELS, boardLabel, paperTitle } from '../../lib/gseb'

// "Import Papers" on the Board Papers page: reads a board-papers bundle
// (.json made from a set of papers: every paper with its MCQs, written
// questions, answers and figures) and adds each paper as a DRAFT. A paper
// that is already in the app (same board, subject, year, exam, medium, set)
// is skipped, so running the same file twice never duplicates anything.
//
// Bundle: { format: 'neetcbt-board-papers', board, subject, papers: [{ year,
// session, set_no, medium, paper_code, duration_min, mcq_count, key_status,
// part_b_rules, mcq: [{ q_no, question, question_image, option1..4,
// option1_image..option4_image, answer (1-4 or null), chapter_no,
// explanation }], written: [{ q_no, section, marks, question,
// question_image, answer, chapter_no }] }], images: { name: dataUrl } }.
// Image fields hold a key of `images`; they are uploaded to the
// question-images bucket and replaced by their public URL.

const FORMAT = 'neetcbt-board-papers'
const IMAGE_FIELDS = ['question_image', 'option1_image', 'option2_image', 'option3_image', 'option4_image']
const sameExam = (a, b) => a.year === b.year && a.session === b.session && (a.medium || 'en') === (b.medium || 'en') && (a.set_no || '') === (b.set_no || '')

async function dataUrlBlob(url) {
  const res = await fetch(url)
  return res.blob()
}

export default function BoardPaperImport({ onClose, onDone }) {
  const [bundle, setBundle] = useState(null)
  const [existing, setExisting] = useState([])
  const [busy, setBusy] = useState(null)
  const [result, setResult] = useState(null)

  async function pick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const b = JSON.parse(await file.text())
      if (b.format !== FORMAT || !Array.isArray(b.papers)) throw new Error('This is not a board papers file.')
      const { data, error } = await supabase.from('gseb_papers').select('year, session, medium, set_no')
        .eq('board', b.board).eq('subject', b.subject)
      if (error) throw error
      setExisting(data || [])
      setBundle(b)
      setResult(null)
    } catch (err) {
      toast.error(err.message || 'Could not read the file')
    }
  }

  const urls = {}
  async function imageUrl(name) {
    if (!name) return null
    if (urls[name]) return urls[name]
    const data = bundle.images?.[name]
    if (!data) return null
    const path = `board-papers/${bundle.board}/${bundle.subject}/${name}`
    const blob = await dataUrlBlob(data)
    const { error } = await supabase.storage.from('question-images').upload(path, blob, { upsert: true, contentType: blob.type || 'image/png' })
    if (error) throw new Error(`Image ${name}: ${error.message}`)
    urls[name] = supabase.storage.from('question-images').getPublicUrl(path).data.publicUrl
    return urls[name]
  }
  async function withImages(row) {
    const out = { ...row }
    for (const f of IMAGE_FIELDS) if (f in out) out[f] = await imageUrl(out[f])
    return out
  }

  async function run() {
    const todo = bundle.papers.filter(p => !existing.some(x => sameExam(x, p)))
    const done = []
    try {
      for (const [i, p] of todo.entries()) {
        const name = paperTitle({ ...p, board: bundle.board, subject: bundle.subject })
        setBusy(`Paper ${i + 1} of ${todo.length}: ${name}`)
        const { data: paper, error } = await supabase.from('gseb_papers').insert({
          board: bundle.board, subject: bundle.subject, year: p.year, session: p.session || 'march', medium: p.medium || 'en',
          set_no: p.set_no || '', paper_code: p.paper_code || null, duration_min: p.duration_min || 60, mcq_count: p.mcq_count ?? p.mcq.length,
          key_status: p.key_status || 'final', part_b_rules: p.part_b_rules || [], is_published: false,
        }).select('id').single()
        if (error) throw new Error(`${name}: ${error.message}`)
        try {
          await addQuestions(paper.id, p)
        } catch (err) {
          // Leave no half-filled paper behind, so the next run imports it again.
          await supabase.from('gseb_papers').delete().eq('id', paper.id)
          throw new Error(`${name}: ${err.message}`)
        }
        done.push({ name, mcq: p.mcq?.length || 0, written: p.written?.length || 0 })
      }
      setResult({ done, skipped: bundle.papers.length - todo.length })
      toast.success(`${done.length} paper${done.length === 1 ? '' : 's'} imported as drafts`)
    } catch (err) {
      setResult({ done, skipped: bundle.papers.length - todo.length, error: err.message })
      toast.error(err.message)
    }
    setBusy(null)
  }

  async function addQuestions(paperId, p) {
    const mcq = []
    for (const q of p.mcq || []) {
      const { answer, ...rest } = await withImages(q)
      const options = [rest.option1, rest.option2, rest.option3, rest.option4].map(x => x || '')
      mcq.push({ ...rest, paper_id: paperId, correct_option: answer ? resolveCorrectOptionValue(`option${answer}`, options) : '' })
    }
    const written = []
    for (const q of p.written || []) written.push({ ...(await withImages(q)), paper_id: paperId })
    if (mcq.length) {
      const { error: e1 } = await supabase.from('gseb_questions').insert(mcq)
      if (e1) throw new Error(`MCQs: ${e1.message}`)
    }
    if (written.length) {
      const { error: e2 } = await supabase.from('gseb_subjective').insert(written)
      if (e2) throw new Error(`written questions: ${e2.message}`)
    }
  }

  const newCount = bundle ? bundle.papers.filter(p => !existing.some(x => sameExam(x, p))).length : 0
  const total = (k) => bundle.papers.reduce((t, p) => t + (p[k]?.length || 0), 0)

  return createPortal(
    <div className="modal-overlay" onClick={() => !busy && onClose()}>
      <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          Import board papers
          <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={!!busy} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body">
          {!bundle && (
            <>
              <p style={{ marginTop: 0 }}>Choose a board papers file (.json). Every paper in it is added as a <b>draft</b>, with its MCQs, written questions, answers and figures. Papers already in the app are skipped.</p>
              <label className="btn btn-primary btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> Choose file
                <input type="file" accept=".json,application/json" onChange={pick} style={{ display: 'none' }} />
              </label>
            </>
          )}
          {bundle && !result && (
            <>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{boardLabel(bundle.board)} {GSEB_SUBJECT_LABELS[bundle.subject]}</div>
              <div className="text-muted" style={{ fontSize: '0.875rem', marginBottom: 10 }}>
                {bundle.papers.length} papers · {total('mcq')} MCQs · {total('written')} written questions · {Object.keys(bundle.images || {}).length} figures
              </div>
              {newCount < bundle.papers.length && (
                <div style={{ fontSize: '0.875rem', marginBottom: 10 }}>{bundle.papers.length - newCount} already in the app, will be skipped.</div>
              )}
              <div style={{ maxHeight: 220, overflowY: 'auto', fontSize: '0.8125rem', border: '1px solid var(--gray-200)', borderRadius: 8, padding: '6px 10px' }}>
                {bundle.papers.map(p => {
                  const there = existing.some(x => sameExam(x, p))
                  return (
                    <div key={`${p.year}-${p.session}-${p.set_no}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', color: there ? 'var(--gray-400)' : undefined }}>
                      <span>{paperTitle({ ...p, board: bundle.board, subject: bundle.subject })}</span>
                      <span>{there ? 'already in app' : `${p.mcq.length} MCQ · ${p.written.length} written`}</span>
                    </div>
                  )
                })}
              </div>
              {busy && <div style={{ marginTop: 10, fontWeight: 600 }}>{busy}</div>}
            </>
          )}
          {result && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: result.error ? '#b45309' : '#15803d' }}>
                {result.error ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
                {result.done.length} paper{result.done.length === 1 ? '' : 's'} imported as drafts{result.skipped ? `, ${result.skipped} skipped (already in the app)` : ''}.
              </div>
              {result.error && <p style={{ fontSize: '0.875rem' }}>Stopped at: {result.error}. Run the import again with the same file to finish; finished papers are skipped.</p>}
              <p style={{ fontSize: '0.875rem' }}>Open each paper to review it, then publish it for students.</p>
            </div>
          )}
        </div>
        <div className="modal-footer">
          {bundle && !result && (
            <button className="btn btn-primary btn-sm" onClick={run} disabled={!!busy || newCount === 0}>
              {busy ? 'Importing…' : `Import ${newCount} paper${newCount === 1 ? '' : 's'}`}
            </button>
          )}
          {result && <button className="btn btn-primary btn-sm" onClick={onDone}>Done</button>}
          {!result && <button className="btn btn-ghost btn-sm" onClick={onClose} disabled={!!busy}>Cancel</button>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
