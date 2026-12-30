// Doubt Desk: the browser side of the doubt-helper server function
// (supabase/functions/doubt-helper). The Claude API key lives only in that
// function; the browser holds a student session token from
// student_login() (migration_student_login.sql), saved at login.
import { supabase } from './supabase'
import { loadSession } from './session'

/** Calls the server function. Throws an Error whose message is safe to show. */
export async function doubtDesk(action, payload = {}) {
  const session = loadSession()
  const token = session?.role === 'student' ? session.token : null
  if (!token) throw new Error('Doubt Desk ke liye ek baar logout karke dobara login karo.')
  const { data, error } = await supabase.functions.invoke('doubt-helper', { body: { action, token, ...payload } })
  if (error) {
    let msg = 'Doubt Desk abhi kaam nahi kar raha. Thodi der baad try karo.'
    try {
      const body = await error.context?.json?.()
      if (body?.error) msg = body.error
    } catch { /* keep the generic message */ }
    throw new Error(msg)
  }
  return data
}
