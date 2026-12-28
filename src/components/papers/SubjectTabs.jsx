import { subjectSections } from '../../lib/onlinePapers'

/**
 * One tab per subject of a paper, with its question range; a tab jumps to that
 * subject's first question. Nothing for a paper of one subject.
 *   note(questionsOfSubject)  optional text after the range
 */
export default function SubjectTabs({ questions, index, onSelect, note }) {
  const sections = subjectSections(questions)
  if (sections.length < 2) return null
  return (
    <div className="op-subject-tabs" role="tablist" aria-label="Subjects">
      {sections.map(sec => {
        const active = index >= sec.start && index <= sec.end
        return (
          <button key={sec.start} role="tab" aria-selected={active} className={`op-subject-tab${active ? ' active' : ''}`} onClick={() => onSelect(sec.start)}>
            <span>{sec.subject}</span>
            <small>Q {sec.start + 1}–{sec.end + 1}{note && ` · ${note(questions.slice(sec.start, sec.end + 1))}`}</small>
          </button>
        )
      })}
    </div>
  )
}
