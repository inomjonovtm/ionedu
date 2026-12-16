import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../api/client'
import Icon from './Icon'
import { CLASS_COLORS, errMsg, fmtDateTime } from './classroomUi'

// Classroom'ga kirish nuqtasi — asosiy sayt sahifalarida (profil, o'qituvchi paneli)
// ko'rinadi, shunda o'quvchi sinf va vazifalarini chap menyusiz ham topadi.

const css = `
  .ch-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  .ch-card { background: var(--white); border: 2px solid var(--line); border-radius: var(--r-card, 20px); box-shadow: var(--hard-sm); padding: 16px; min-width: 0; }
  .ch-card h4 { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-family: var(--font-display); font-size: 16px; font-weight: 800; letter-spacing: -.02em; margin: 0 0 10px; }
  .ch-card h4 a { font-family: var(--font-body, inherit); font-size: 12.5px; font-weight: 700; color: var(--text-3); display: inline-flex; align-items: center; gap: 4px; }
  .ch-card h4 a:hover { color: var(--text); }
  .ch-row { display: flex; align-items: center; gap: 12px; padding: 10px 4px; border-top: 1.5px dashed var(--border); color: inherit; text-decoration: none; }
  .ch-row:first-of-type { border-top: none; }
  .ch-row:hover .t { text-decoration: underline; }
  .ch-row .bar { width: 6px; align-self: stretch; border-radius: 4px; flex-shrink: 0; }
  .ch-row .sw { width: 36px; height: 36px; border-radius: 11px; flex-shrink: 0; color: #fff; display: flex; align-items: center; justify-content: center; border: 2px solid var(--line); }
  .ch-row .b { flex: 1; min-width: 0; }
  .ch-row .t { font-weight: 700; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ch-row .s { font-size: 12px; color: var(--text-3); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ch-row .tag { font-family: var(--font-mono); font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 8px; flex-shrink: 0; }
  .ch-row .tag.late { background: var(--coral-soft); color: var(--red-600); }
  .ch-row .tag.soon { background: var(--sun-soft); color: var(--amber-600); }
  .ch-empty { font-size: 13.5px; color: var(--text-3); padding: 10px 4px 4px; line-height: 1.5; }
  .ch-join { display: flex; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1.5px dashed var(--border); }
  .ch-join input { flex: 1; min-width: 0; font-family: var(--font-mono); letter-spacing: .18em; text-transform: uppercase; text-align: center; }
  .ch-cta { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  .ch-tutor { display: flex; align-items: center; gap: 14px; }
  .ch-tutor .ic { width: 46px; height: 46px; border-radius: 14px; background: var(--sun); color: #14213D; border: 2px solid var(--line); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  @media (max-width: 860px) { .ch-grid { grid-template-columns: minmax(0, 1fr); } }
`

const DAY = 86400000

function dueTag(a) {
  if (!a.due_at) return null
  const left = Date.parse(a.due_at) - Date.now()
  if (left < 0) return <span className="tag late">Muddati o'tdi</span>
  if (left < 2 * DAY) return <span className="tag soon">Tez orada</span>
  return null
}

function JoinByCode() {
  const [code, setCode] = useState('')
  const qc = useQueryClient()
  const navigate = useNavigate()
  const join = useMutation({
    mutationFn: () => api.post('/classrooms/join/', { code: code.trim() }),
    onSuccess: (r) => {
      toast.success(`«${r.data.name}» ga qo'shildingiz`)
      qc.invalidateQueries({ queryKey: ['classrooms'] })
      qc.invalidateQueries({ queryKey: ['hub-classes'] })
      navigate(`/classes/${r.data.id}`)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <form className="ch-join" onSubmit={e => { e.preventDefault(); join.mutate() }}>
      <input className="input" value={code} maxLength={8} placeholder="SINF KODI"
        onChange={e => setCode(e.target.value.toUpperCase())} aria-label="Sinf kodi" />
      <button className="btn btn-primary btn-sm" disabled={code.trim().length < 4 || join.isPending}>
        {join.isPending ? '…' : "Qo'shilish"}
      </button>
    </form>
  )
}

function ClassRows({ classes, empty }) {
  if (!classes.length) return <div className="ch-empty">{empty}</div>
  return classes.slice(0, 5).map(c => (
    <Link key={c.id} to={`/classes/${c.id}`} className="ch-row">
      <span className="sw" style={{ background: CLASS_COLORS[c.color] || CLASS_COLORS.green }}>
        <Icon name={c.edu_level === 'university' ? 'grad' : 'school'} size={16} />
      </span>
      <span className="b">
        <span className="t" style={{ display: 'block' }}>{c.name}</span>
        <span className="s" style={{ display: 'block' }}>
          {c.kind_label}{c.subject ? ` · ${c.subject}` : ''} · {c.students_count} o'quvchi
        </span>
      </span>
      <Icon name="chevR" size={15} />
    </Link>
  ))
}

/** O'quvchi: yaqin vazifalar + sinflar + kod bilan qo'shilish. */
export function StudentClassroomHub() {
  const { data: classes = [] } = useQuery({
    queryKey: ['hub-classes'],
    queryFn: () => api.get('/classrooms/').then(r => r.data),
  })
  const { data: items = [] } = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => api.get('/assignments/?kind=assignment').then(r => r.data),
  })
  const pending = items
    .filter(a => !a.my_submission)
    .sort((x, y) => (x.due_at ? Date.parse(x.due_at) : Number.MAX_SAFE_INTEGER) - (y.due_at ? Date.parse(y.due_at) : Number.MAX_SAFE_INTEGER))

  return (
    <>
      <style>{css}</style>
      <div className="ch-grid fade-up fade-up-d1">
        <div className="ch-card">
          <h4>
            Bajarilishi kerak{pending.length > 0 ? ` · ${pending.length}` : ''}
            <Link to="/assignments">Barcha vazifalar <Icon name="arrowR" size={13} /></Link>
          </h4>
          {pending.length === 0 ? (
            <div className="ch-empty">
              {classes.length
                ? "Hozircha topshirilmagan vazifa yo'q. Barakalla!"
                : "Sinfga qo'shilganingizdan keyin o'qituvchi bergan vazifalar shu yerda chiqadi."}
            </div>
          ) : pending.slice(0, 4).map(a => (
            <Link key={a.id} to={`/classes/${a.classroom}/a/${a.id}`} className="ch-row">
              <span className="bar" style={{ background: CLASS_COLORS[a.classroom_color] || CLASS_COLORS.green }} />
              <span className="b">
                <span className="t" style={{ display: 'block' }}>{a.title}</span>
                <span className="s" style={{ display: 'block' }}>
                  {a.classroom_name} · {a.due_at ? fmtDateTime(a.due_at) : 'Muddatsiz'}
                </span>
              </span>
              {dueTag(a)}
            </Link>
          ))}
        </div>

        <div className="ch-card">
          <h4>
            Sinflarim
            <Link to="/classes">Hammasi <Icon name="arrowR" size={13} /></Link>
          </h4>
          <ClassRows classes={classes} empty="Siz hali hech qaysi sinf yoki guruhga qo'shilmagansiz. O'qituvchingiz bergan kodni kiriting:" />
          <JoinByCode />
        </div>
      </div>
    </>
  )
}

/** O'qituvchi / admin: sinf va guruhlar ro'yxati. */
export function TeacherClassroomHub({ title = 'Sinf va guruhlarim' }) {
  const { data: classes = [], isLoading } = useQuery({
    queryKey: ['hub-classes'],
    queryFn: () => api.get('/classrooms/').then(r => r.data),
  })
  const students = classes.reduce((s, c) => s + (c.students_count || 0), 0)
  return (
    <>
      <style>{css}</style>
      <div className="ch-card fade-up fade-up-d1">
        <h4>
          {title}{classes.length > 0 ? ` · ${classes.length}` : ''}
          <Link to="/classes">Hammasi <Icon name="arrowR" size={13} /></Link>
        </h4>
        {isLoading ? <div className="ch-empty">Yuklanmoqda…</div> : (
          <ClassRows classes={classes}
            empty="Sinf (maktab) yoki guruh (universitet) oching, o'quvchilarga kod bering va vazifa topshiriqlar yuboring." />
        )}
        <div className="ch-cta">
          <Link to="/classes" className="btn btn-primary btn-sm"><Icon name="plus" size={14} /> Sinf / guruh ochish</Link>
          {students > 0 && <span className="text-sm text-muted" style={{ alignSelf: 'center' }}>Jami {students} o'quvchi</span>}
        </div>
      </div>
    </>
  )
}

/** Tyutor: kabinetga yo'l. */
export function TutorHubCard() {
  return (
    <>
      <style>{css}</style>
      <div className="ch-card ch-tutor fade-up fade-up-d1">
        <span className="ic"><Icon name="target" size={22} /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 15 }}>Tyutor kabineti</b>
          <span className="text-sm text-muted">O'quvchilar, davomat, o'zlashtirish, ota-onalar va hisobotlar</span>
        </span>
        <Link to="/tutor" className="btn btn-primary btn-sm">Ochish <Icon name="arrowR" size={14} /></Link>
      </div>
    </>
  )
}
