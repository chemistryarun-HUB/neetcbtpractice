// Student profile options shared by the admin and faculty screens.
import { supabase } from './supabase'
import { loadSession } from './session'

export const CLASSES = ['Class 11', 'Class 12', 'Class 13 (Repeater)']

// The exam a student is preparing for. Practice content is the same NEET
// level-wise course for now; the exam is stored so batches can be filtered
// and reports show "JEE 2027" instead of "NEET 2027".
export const EXAMS = ['NEET', 'JEE']

// Target years on offer: this year's exam until it is over (both NEET and
// JEE Main finish by May), then the next four years.
export function targetYears(now = new Date()) {
  const first = now.getFullYear() + (now.getMonth() >= 5 ? 1 : 0)
  return [0, 1, 2, 3].map(i => String(first + i))
}

// Options for a year dropdown, keeping a student's older year selectable.
export function yearOptions(current) {
  const years = targetYears()
  return current && !years.includes(current) ? [current, ...years] : years
}

export const examOf = s => (s?.exam === 'JEE' ? 'JEE' : 'NEET')

// "NEET 2027", or just "NEET" when no year is set.
export function examTarget(s) {
  return s?.neet_year ? `${examOf(s)} ${s.neet_year}` : examOf(s)
}

// ── Batches: a free name on each student (migration_student_batch.sql) ──
export const batchesOf = students => [...new Set((students || []).map(s => s.batch).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

// Tidies a typed name, and reuses a batch that differs only in capitals.
export function cleanBatch(name, batches = []) {
  const b = String(name || '').trim().replace(/\s+/g, ' ')
  return batches.find(x => x.toLowerCase() === b.toLowerCase()) || b
}

/** Admin only: puts the students in one batch, or in none when it is empty. */
export async function saveBatch(ids, batch) {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase.from('students').update({ batch: batch || null }).in('id', ids.slice(i, i + 100))
    if (error) throw new Error(error.message)
  }
}

// ── A student's own session (migration_student_login.sql) ──
// The students table is open to the admin only. Students and faculty reach it
// through server functions that check their session token.
const studentToken = () => { const s = loadSession(); return s?.role === 'student' ? s.token : null }

export async function studentLogin(roll, password) {
  const { data, error } = await supabase.rpc('student_login', { p_roll: roll, p_password: password })
  if (error) throw new Error(error.message)
  return data   // { token, student }
}

/** The signed-in student's row as saved now, as { data, error }. */
export const studentMe = () => supabase.rpc('student_me', { p_token: studentToken() })

export const isSessionExpired = error => /^Session expired/.test(error?.message || '')

export async function studentLogout() {
  try { await supabase.rpc('student_logout', { p_token: studentToken() }) } catch { /* offline */ }
}

export async function studentChangePassword(newPassword) {
  const { data, error } = await supabase.rpc('student_change_password', { p_token: studentToken(), p_new: newPassword })
  if (error) throw new Error(error.message)
  return data
}

export async function adminSetStudentPassword(studentId, password) {
  const { error } = await supabase.rpc('admin_set_student_password', { p_student_id: studentId, p_password: password })
  if (error) throw new Error(error.message)
}

// ── Lists for the admin and faculty screens ──
// Everything the admin screens show. The password is never fetched.
export const ADMIN_STUDENT_COLUMNS = 'id, name, roll_number, class, exam, neet_year, medium, batch, is_active, is_first_login, phone_student, phone_mother, phone_father, created_at'

/**
 * Every student by name, all pages (the server returns at most 1000 rows at a
 * time). For faculty the server decides the columns: no phones, no password.
 */
export async function fetchStudents(columns = 'id, name, roll_number') {
  const session = loadSession()
  if (session?.role === 'faculty') {
    const { data, error } = await supabase.rpc('faculty_students', { p_token: session.token })
    if (error) throw new Error(error.message)
    return data || []
  }
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('students').select(columns).order('name').order('id').range(from, from + 999)
    if (error) throw error
    out.push(...data)
    if (data.length < 1000) return out
  }
}

export async function fetchActiveStudents(columns) {
  return (await fetchStudents(columns)).filter(s => s.is_active !== false)
}
