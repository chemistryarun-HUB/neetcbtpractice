import { useState } from 'react'
import toast from 'react-hot-toast'
import { Copy, MessageCircle, X } from 'lucide-react'
import { adminSetStudentPassword } from '../../lib/students'

const random = n => crypto.getRandomValues(new Uint32Array(1))[0] % n

// Four letters picked at random from the name, one of them capital, and four
// random digits, like "hJao2173".
function suggest(name) {
  const pool = [...((name || '').toLowerCase().replace(/[^a-z]/g, '') || 'neet')]
  const letters = []
  while (letters.length < 4 && pool.length) letters.push(pool.splice(random(pool.length), 1)[0])
  const capital = random(letters.length)
  return letters.map((c, i) => (i === capital ? c.toUpperCase() : c)).join('') + String(random(10000)).padStart(4, '0')
}

/**
 * Gives a student who forgot their password a new one. Passwords are stored
 * hashed, so this window is the only time the admin can read it.
 */
export default function NewPassword({ student, messageUrl, onClose }) {
  const [password, setPassword] = useState(() => suggest(student.name))
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  async function save(e) {
    e.preventDefault()
    setBusy(true)
    try {
      await adminSetStudentPassword(student.id, password)
      setSaved(true)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(password); toast.success('Password copied') } catch { toast.error('Could not copy. Please note it down.') }
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="New password">
      <form className="modal" style={{ maxWidth: 460 }} onSubmit={save}>
        <div className="modal-header">
          <span>New password: {student.name}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="modal-body" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>Roll number: <code style={{ fontWeight: 700 }}>{student.roll_number}</code></div>
          {saved ? (
            <>
              <div>New password: <code style={{ fontWeight: 700, fontSize: '1.25rem' }}>{password}</code></div>
              <div className="text-muted" style={{ fontSize: '0.85rem' }}>It works now, and the old password does not. Send it before you close this window: it cannot be shown again.</div>
            </>
          ) : (
            <>
              <div className="form-group" style={{ margin: 0 }}>
                <label htmlFor="new-password">New password</label>
                <input id="new-password" className="form-control" value={password} minLength={4} required autoComplete="off"
                  onChange={e => setPassword(e.target.value.trim())} />
              </div>
              <div className="text-muted" style={{ fontSize: '0.85rem' }}>Keep this one or type your own. The student will be signed out on every device.</div>
            </>
          )}
        </div>
        <div className="modal-footer">
          {saved ? (
            <>
              <button type="button" className="btn btn-outline" onClick={copy}><Copy size={15} /> Copy</button>
              {student.phone_student && (
                <a className="btn" style={{ background: '#25d366', color: '#fff' }} target="_blank" rel="noreferrer"
                  href={messageUrl(student.phone_student, student.name, student.roll_number, password)}>
                  <MessageCircle size={15} /> Send on WhatsApp
                </a>
              )}
              <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || password.length < 4}>{busy ? 'Saving…' : 'Set password'}</button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}
