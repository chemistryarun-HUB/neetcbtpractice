import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { BOARDS, saveBoard } from '../../lib/gseb'

export default function Topbar({ links }) {
  const { logout, user, role } = useAuth()
  const navigate = useNavigate()
  // On a phone the links don't fit in one row: they fold behind a menu button.
  const [open, setOpen] = useState(false)

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  const displayName = role === 'admin' ? 'Admin' : (user?.name || user?.email || 'Faculty')
  const homePath = role === 'admin' ? '/admin' : '/faculty/dashboard'

  return (
    <header className="topbar">
      <div className="topbar-brand" style={{ cursor: 'pointer' }} onClick={() => navigate(homePath)}>NEETCBT</div>
      <button className="topbar-menu" onClick={() => setOpen(o => !o)} aria-label="Menu" aria-expanded={open}>
        {open ? <X size={22} /> : <Menu size={22} />}
      </button>
      <nav className={`topbar-nav${open ? ' open' : ''}`}>
        {links.map(l => l.label === 'Board Papers'
          ? <BoardMenu key={l.to} to={l.to} onPick={() => setOpen(false)} />
          : (
            <NavLink key={l.to} to={l.to} end={l.end} onClick={() => setOpen(false)}>
              {l.label}
            </NavLink>
          ))}
        <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.8rem', padding: '0 0.5rem' }}>
          {displayName}
        </span>
        <button onClick={handleLogout} title="Logout">
          <LogOut size={16} /><span className="topbar-only-menu"> Logout</span>
        </button>
      </nav>
    </header>
  )
}

// "Board Papers" in the menu opens a small list of boards (GSEB, CBSE).
function BoardMenu({ to, onPick }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()
  const active = location.pathname.startsWith(to)
  const current = new URLSearchParams(location.search).get('board')

  useEffect(() => {
    if (!open) return
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  function pick(board) {
    saveBoard(board)
    setOpen(false)
    onPick()
    navigate(`${to}?board=${board}`)
  }

  return (
    <div className="topbar-dd" ref={ref}>
      <button className={`topbar-dd-btn${active ? ' active' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open} aria-haspopup="menu">
        Board Papers <ChevronDown size={14} />
      </button>
      <div className={`topbar-dd-menu${open ? ' open' : ''}`} role="menu">
        {BOARDS.map(b => (
          <button key={b.id} role="menuitem" className={active && current === b.id ? 'on' : ''} onClick={() => pick(b.id)}>
            <b>{b.label}</b><small>{b.name === b.label ? b.classLabel : b.name}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
