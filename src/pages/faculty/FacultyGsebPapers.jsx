import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useSearchParams } from 'react-router-dom'
import Topbar from '../../components/shared/Topbar'
import GsebPdfButton from '../../components/shared/GsebPdfButton'
import { useAuth } from '../../hooks/useAuth'
import { supabase } from '../../lib/supabase'
import { FACULTY_NAV } from '../../lib/faculty'
import { GSEB_SUBJECTS, GSEB_MEDIUM_LABELS, BOARD_IDS, savedBoard, saveBoard, boardSubjects, boardOf, paperExam } from '../../lib/gseb'
import { BoardSwitch } from '../../components/shared/GsebHub'

// Published board papers (GSEB and CBSE), each downloadable as a two-column PDF with or
// without the answer key, for printing or sharing in class.
export default function FacultyGsebPapers() {
  const { user } = useAuth()
  const [papers, setPapers] = useState([])
  const [loading, setLoading] = useState(true)
  // Open on the faculty member's own subject when they have one.
  const mine = GSEB_SUBJECTS.find(s => (user?.subjects || []).some(x => x.toLowerCase() === s.label.toLowerCase()))
  const [subject, setSubject] = useState(mine?.id || GSEB_SUBJECTS[0].id)
  const [board, setBoardState] = useState(savedBoard())
  const setBoard = b => { saveBoard(b); setBoardState(b); if (!boardSubjects(b).some(s => s.id === subject)) setSubject(boardSubjects(b)[0].id) }
  const SUBJECTS = boardSubjects(board)
  // The menu's Board Papers > GSEB / CBSE opens this page with ?board=.
  const [params] = useSearchParams()
  const asked = params.get('board')
  useEffect(() => { if (BOARD_IDS.includes(asked) && asked !== board) setBoard(asked) }, [asked]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    supabase.from('gseb_papers').select('*, gseb_subjective(count)').eq('is_published', true)
      .order('year', { ascending: false }).order('session').order('set_no')
      .then(({ data, error }) => {
        if (error) toast.error(error.message)
        setPapers(data || [])
        setLoading(false)
      })
  }, [])

  const boardPapers = papers.filter(p => boardOf(p) === board)
  const shown = boardPapers.filter(p => p.subject === subject)
  return (
    <div className="dashboard">
      <Topbar links={FACULTY_NAV} />
      <div className="page-content">
        <div className="page-header">
          <div>
            <h2 style={{ marginBottom: 2 }}>Board Papers</h2>
            <div className="text-muted" style={{ fontSize: '0.875rem' }}>
              Download any paper as an A4, two-column PDF, with or without the answer key.
            </div>
          </div>
        </div>

        <BoardSwitch board={board} onChange={setBoard} counts={Object.fromEntries(BOARD_IDS.map(b => [b, papers.filter(p => boardOf(p) === b).length]))} />

        <div className="tabs">
          {SUBJECTS.map(s => (
            <button key={s.id} className={`tab-btn${subject === s.id ? ' active' : ''}`} onClick={() => setSubject(s.id)}>
              {s.label} · {boardPapers.filter(p => p.subject === s.id).length}
            </button>
          ))}
        </div>

        {loading ? <div className="loading-screen" style={{ minHeight: 200 }}><div className="spinner" /></div> : shown.length === 0 ? (
          <div className="empty-state">No published papers for this subject yet.</div>
        ) : (
          <div className="card" style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr><th>Year</th><th>Paper</th><th>Medium</th><th>Code</th><th>MCQs</th><th>Written</th><th style={{ textAlign: 'right' }}>PDF</th></tr>
              </thead>
              <tbody>
                {shown.map(p => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 700 }}>{p.year}</td>
                    <td>{paperExam(p).split(' · ').slice(1).join(' · ') || 'Board Exam'}{boardOf(p) === 'gseb' && p.set_no ? ` · Set ${p.set_no}` : ''}</td>
                    <td>{GSEB_MEDIUM_LABELS[p.medium] || p.medium}</td>
                    <td>{p.paper_code || '–'}</td>
                    <td>{p.mcq_count} MCQs</td>
                    <td>{p.gseb_subjective?.[0]?.count || 0} questions</td>
                    <td style={{ textAlign: 'right' }}><GsebPdfButton paper={p} label="Download PDF" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
