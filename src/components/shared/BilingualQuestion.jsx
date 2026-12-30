import { useEffect, useState } from 'react'
import { Languages } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { optionEntries } from '../../lib/questionOptions'
import QuestionView from './QuestionView'

// The English original of a Gujarati question has the same Q ID without the G.
const twinQid = q => (q?.medium === 'gu' || /G$/.test(q?.qid || '') ? (q.qid || '').replace(/G$/, '') || null : null)

// Fetched once per question for the life of the page. Failed fetches are not
// kept, so a dropped connection can be retried by pressing the button again.
const cache = new Map()

/**
 * QuestionView plus, on a Gujarati question, a small button that switches
 * between Gujarati and the English original it was translated from. English
 * questions render exactly as QuestionView does.
 *
 * The English options come in the same order as the Gujarati ones on screen
 * (they are matched by slot), and picking one there picks the same slot.
 */
export default function BilingualQuestion(props) {
  // Keyed, so the next question always opens in Gujarati.
  return twinQid(props.q) ? <Bilingual key={props.q.id} {...props} /> : <QuestionView {...props} />
}

function Bilingual({ q, options, ...rest }) {
  const qid = twinQid(q)
  const [english, setEnglish] = useState(false)
  const [twin, setTwin] = useState(cache.get(qid))   // undefined = not loaded, null = no such question
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!english || twin !== undefined) return
    let live = true
    setFailed(false)
    supabase.from('questions').select('*').eq('qid', qid).maybeSingle().then(({ data, error }) => {
      if (!live) return
      if (error) { setFailed(true); return }
      cache.set(qid, data || null)
      setTwin(data || null)
    }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [english, twin, qid])

  // Same slots, same order on screen: option 3 in Gujarati is option 3 in English.
  const twinOptions = twin && options && options.map(o => optionEntries(twin).find(e => e.key === o.key) || o)
  const note = (text, color) => <div style={{ color, fontSize: '0.875rem' }}>{text}</div>

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '-0.5rem -0.25rem 0.5rem 0' }}>
        <button type="button" onClick={() => setEnglish(v => !v)}
          title={english ? 'Back to the Gujarati question' : 'See this question in English'}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', fontWeight: 700,
            padding: '0.35rem 0.75rem', borderRadius: 999, cursor: 'pointer', border: '1.5px solid var(--primary)',
            background: english ? 'var(--primary)' : '#fff', color: english ? '#fff' : 'var(--primary)',
          }}>
          <Languages size={14} /> {english ? 'ગુજરાતી' : 'English'}
        </button>
      </div>
      {!english ? <QuestionView q={q} options={options} {...rest} />
        : twin ? <div lang="en"><QuestionView q={twin} options={twinOptions || undefined} {...rest} /></div>
        : twin === null ? note(`No English question with Q ID ${qid}.`, '#b45309')
        : failed ? note('Could not load the English question. Check the internet and press the button again.', '#b45309')
        : note('Loading the English question…', 'var(--gray-500)')}
    </div>
  )
}
