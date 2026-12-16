import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { Panel, EmptyState } from '../../components/Dash'
import { useAuth } from '../../store/auth'
import { ClassForm } from './ClassList'
import {
  CLASS_COLORS, ATTENDANCE, ASSIGNMENT_KINDS, layoutKind, errMsg, fmtDate, fmtDateTime, todayISO,
  Modal, SegTabs, Pill, Avatar, scoreTone, studentEduLine, downloadCsv,
} from '../../components/classroomUi'

const css = `
  .cls-hero { border-radius: 18px; padding: 26px 28px; color: #fff; margin-bottom: 20px; position: relative; overflow: hidden; }
  .cls-hero h1 { color: #fff; font-size: 28px; margin: 0 0 6px; letter-spacing: -0.03em; }
  .cls-hero .meta { opacity: .92; font-size: 14px; display: flex; gap: 14px; flex-wrap: wrap; }
  .cls-hero .code {
    position: absolute; right: 24px; top: 22px; background: rgba(255,255,255,.16); border-radius: 12px;
    padding: 8px 14px; text-align: center;
  }
  .cls-hero .code .k { font-size: 10px; text-transform: uppercase; letter-spacing: .1em; opacity: .85; }
  .cls-hero .code .v { font-family: var(--font-mono); font-size: 20px; font-weight: 700; letter-spacing: .15em; }
  .stream-item { display: flex; gap: 14px; padding: 16px 20px; border-bottom: 1px solid var(--border-2); text-decoration: none; color: inherit; }
  .stream-item:last-child { border-bottom: none; }
  .stream-item:hover { background: var(--paper); }
  .stream-ico { width: 38px; height: 38px; border-radius: 12px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: #fff; }
  .att-btns { display: inline-flex; gap: 4px; flex-wrap: wrap; }
  .att-btns button { padding: 5px 10px; border-radius: 8px; font-size: 12px; border: 1px solid var(--border); background: var(--white); cursor: pointer; color: var(--text-3); }
  .att-btns button.on.green { background: var(--green-50); border-color: var(--green-600); color: var(--green-800); }
  .att-btns button.on.amber { background: var(--amber-50); border-color: var(--amber-600); color: var(--amber-600); }
  .att-btns button.on.blue { background: var(--blue-50); border-color: var(--blue-600); color: var(--blue-600); }
  .att-btns button.on.red { background: var(--red-50); border-color: var(--red-600); color: var(--red-600); }
  .gb-cell { font-family: var(--font-mono); font-size: 12.5px; text-align: center; }
  .gb-table th { white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 720px) { .cls-hero .code { position: static; margin-top: 14px; display: inline-block; } }
`

export function AssignmentForm({ classroomId, initial, onSaved, onClose }) {
  const [f, setF] = useState(() => ({
    kind: initial?.kind || 'assignment',
    title: initial?.title || '',
    description: initial?.description || '',
    link: initial?.link || '',
    due_at: initial?.due_at ? new Date(new Date(initial.due_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
    max_score: initial?.max_score || 100,
  }))
  const [file, setFile] = useState(null)
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('classroom', classroomId)
      fd.append('kind', f.kind)
      fd.append('title', f.title)
      fd.append('description', f.description)
      fd.append('link', f.link)
      fd.append('max_score', f.max_score || 100)
      fd.append('due_at', f.kind === 'assignment' && f.due_at ? new Date(f.due_at).toISOString() : '')
      if (file) fd.append('attachment', file)
      const cfg = { headers: { 'Content-Type': 'multipart/form-data' } }
      return initial?.id ? api.patch(`/assignments/${initial.id}/`, fd, cfg) : api.post('/assignments/', fd, cfg)
    },
    onSuccess: (r) => { toast.success(initial ? 'Saqlandi' : "E'lon qilindi"); onSaved?.(r.data) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <form onSubmit={e => { e.preventDefault(); save.mutate() }}>
      <div className="field">
        <SegTabs value={f.kind} onChange={v => set('kind', v)}
          items={Object.entries(ASSIGNMENT_KINDS).map(([value, k]) => ({ value, label: k.label }))} />
      </div>
      <div className="field">
        <label className="label">Sarlavha *</label>
        <input className="input" required value={f.title} onChange={e => set('title', e.target.value)}
          placeholder={f.kind === 'assignment' ? "Masalan: 5-mavzu bo'yicha xarita chizish" : ''} />
      </div>
      <div className="field">
        <label className="label">{f.kind === 'assignment' ? "Ko'rsatma" : 'Matn'}</label>
        <textarea className="textarea" rows={4} value={f.description} onChange={e => set('description', e.target.value)} />
      </div>
      {f.kind === 'assignment' && (
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
          <div className="field">
            <label className="label">Topshirish muddati</label>
            <input className="input" type="datetime-local" value={f.due_at} onChange={e => set('due_at', e.target.value)} />
          </div>
          <div className="field">
            <label className="label">Maks. ball</label>
            <input className="input" type="number" min={1} max={1000} value={f.max_score} onChange={e => set('max_score', e.target.value)} />
          </div>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label className="label">Havola</label>
          <input className="input" type="url" value={f.link} onChange={e => set('link', e.target.value)} placeholder="https://…" />
        </div>
        <div className="field">
          <label className="label">Fayl {initial?.attachment && <span className="text-xs text-muted">(mavjud)</span>}</label>
          <input className="input" type="file" onChange={e => setFile(e.target.files?.[0] || null)} style={{ paddingTop: 8 }} />
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Bekor qilish</button>
        <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Saqlanmoqda…' : (initial ? 'Saqlash' : "E'lon qilish")}</button>
      </div>
    </form>
  )
}

function studentStatus(a) {
  if (a.kind !== 'assignment') return null
  const s = a.my_submission
  if (s?.status === 'graded') return <Pill tone={scoreTone(s.percent)}>{s.score}/{a.max_score}</Pill>
  if (s) return <Pill tone="blue">Topshirildi</Pill>
  if (a.due_at && new Date(a.due_at) < new Date()) return <Pill tone="red">Muddati o'tgan</Pill>
  return <Pill tone="gray">Bajarilmagan</Pill>
}

function StreamTab({ c, manage }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const { data: items = [] } = useQuery({
    queryKey: ['assignments', c.id],
    queryFn: () => api.get(`/assignments/?classroom=${c.id}`).then(r => r.data),
  })
  return (
    <>
      {manage && (
        <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 18px', marginBottom: 16, cursor: 'pointer' }} onClick={() => setOpen(true)}>
          <Avatar user={{ initials: '+' }} size={34} tone="teal" />
          <span className="text-muted" style={{ flex: 1 }}>Topshiriq, material yoki e'lon qo'shish…</span>
          <span className="btn btn-primary btn-sm"><Icon name="plus" size={13} /> Yangi</span>
        </div>
      )}
      <Panel title="Lenta" count={items.length}>
        {items.length === 0 ? (
          <EmptyState icon="fileText" title="Hozircha hech narsa yo'q"
            sub={manage ? "Birinchi topshiriq yoki e'lonni joylang." : "O'qituvchi topshiriq berganda shu yerda ko'rinadi."} />
        ) : items.map(a => {
          const k = ASSIGNMENT_KINDS[a.kind] || ASSIGNMENT_KINDS.assignment
          return (
            <Link key={a.id} to={`/classes/${c.id}/a/${a.id}`} className="stream-item">
              <span className="stream-ico" style={{ background: CLASS_COLORS[c.color] || CLASS_COLORS.green }}><Icon name={k.icon} size={17} /></span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{a.title}</div>
                <div className="text-xs text-muted" style={{ marginTop: 3 }}>
                  {k.label} · {fmtDate(a.created_at)}
                  {a.due_at && <> · Muddat: <b>{fmtDateTime(a.due_at)}</b></>}
                </div>
                {a.kind === 'announcement' && a.description && (
                  <div className="text-sm" style={{ marginTop: 6, color: 'var(--text-2)', whiteSpace: 'pre-wrap' }}>
                    {a.description.slice(0, 280)}{a.description.length > 280 ? '…' : ''}
                  </div>
                )}
              </div>
              <div style={{ flexShrink: 0, alignSelf: 'center' }}>
                {manage && a.kind === 'assignment'
                  ? <span className="text-xs text-muted font-mono">{a.submissions_count}/{c.students_count} topshirdi</span>
                  : studentStatus(a)}
              </div>
            </Link>
          )
        })}
      </Panel>
      {open && (
        <Modal title="Yangi post" onClose={() => setOpen(false)} width={600}>
          <AssignmentForm classroomId={c.id} onClose={() => setOpen(false)} onSaved={() => {
            setOpen(false); qc.invalidateQueries({ queryKey: ['assignments', c.id] }); qc.invalidateQueries({ queryKey: ['classroom', String(c.id)] })
          }} />
        </Modal>
      )}
    </>
  )
}

function MembersTab({ c, manage }) {
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const { data } = useQuery({
    queryKey: ['class-members', c.id],
    queryFn: () => api.get(`/classrooms/${c.id}/members/`).then(r => r.data),
  })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['class-members', c.id] }); qc.invalidateQueries({ queryKey: ['classroom', String(c.id)] }) }
  const add = useMutation({
    mutationFn: () => api.post(`/classrooms/${c.id}/add_student/`, { email }),
    onSuccess: () => { toast.success("Qo'shildi"); setEmail(''); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const remove = useMutation({
    mutationFn: (sid) => api.post(`/classrooms/${c.id}/remove_student/`, { student_id: sid }),
    onSuccess: refresh,
  })
  const regen = useMutation({
    mutationFn: () => api.post(`/classrooms/${c.id}/regenerate_code/`),
    onSuccess: () => { toast.success('Yangi kod yaratildi'); qc.invalidateQueries({ queryKey: ['classroom', String(c.id)] }) },
  })
  const members = data?.members || []
  return (
    <div className="two-col" style={{ gridTemplateColumns: manage ? '2fr 1fr' : '1fr' }}>
      <Panel title={c.edu_level === 'university' ? 'Talabalar' : "O'quvchilar"} count={members.length}>
        {data?.teacher && (
          <div className="row-line" style={{ background: 'var(--paper)' }}>
            <Avatar user={data.teacher} tone="teal" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{data.teacher.display_name}</div>
              <div className="text-xs text-muted">O'qituvchi</div>
            </div>
            <Link to={`/messages?to=${data.teacher.id}`} className="icon-btn" title="Xabar yozish"><Icon name="comment" size={15} /></Link>
          </div>
        )}
        {members.length === 0 ? (
          <EmptyState small icon="users" title="Hali a'zolar yo'q" sub={manage ? "Kodni o'quvchilarga yuboring yoki email orqali qo'shing." : ''} />
        ) : members.map(m => (
          <div key={m.id} className="row-line">
            <Avatar user={m.student} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{m.student.display_name}</div>
              <div className="text-xs text-muted">{manage ? (m.student.email || studentEduLine(m.student)) : `Qo'shilgan: ${fmtDate(m.joined_at)}`}</div>
            </div>
            {manage && (
              <>
                <Link to={`/messages?to=${m.student.id}`} className="icon-btn" title="Xabar yozish"><Icon name="comment" size={15} /></Link>
                <button className="icon-btn" title="Chiqarish" onClick={() => { if (confirm(`${m.student.display_name} ni chiqarasizmi?`)) remove.mutate(m.student.id) }}>
                  <Icon name="trash" size={15} />
                </button>
              </>
            )}
          </div>
        ))}
      </Panel>
      {manage && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: 20 }}>
            <div className="text-xs text-muted" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>Taklif kodi</div>
            <div className="font-mono" style={{ fontSize: 30, fontWeight: 700, letterSpacing: '.2em', margin: '6px 0 12px' }}>{c.code}</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => { navigator.clipboard?.writeText(c.code); toast.success('Nusxalandi') }}>
                <Icon name="link" size={13} /> Nusxalash
              </button>
              <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Eski kod ishlamay qoladi. Davom etasizmi?")) regen.mutate() }}>
                <Icon name="rotate" size={13} /> Yangilash
              </button>
            </div>
          </div>
          <form className="card" style={{ padding: 20 }} onSubmit={e => { e.preventDefault(); add.mutate() }}>
            <div style={{ fontWeight: 600, marginBottom: 10 }}>Email orqali qo'shish</div>
            <input className="input" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="oquvchi@email.com" />
            <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} disabled={add.isPending}>Qo'shish</button>
          </form>
        </div>
      )}
    </div>
  )
}

function AttendanceTab({ c, manage }) {
  const qc = useQueryClient()
  const [date, setDate] = useState(todayISO())
  const [marks, setMarks] = useState({})
  const { data } = useQuery({
    queryKey: ['class-attendance', c.id, date],
    queryFn: () => api.get(`/classrooms/${c.id}/attendance/?date=${date}`).then(r => r.data),
  })
  useEffect(() => {
    if (!data) return
    const m = {}
    data.members.forEach(r => { m[r.student.id] = { status: r.status || '', note: r.note || '' } })
    setMarks(m)
  }, [data])
  const save = useMutation({
    mutationFn: () => api.post(`/classrooms/${c.id}/attendance/`, {
      date,
      records: Object.entries(marks).filter(([, v]) => v.status).map(([sid, v]) => ({ student: Number(sid), status: v.status, note: v.note })),
    }),
    onSuccess: (r) => { toast.success(`${r.data.saved} ta yozuv saqlandi`); qc.invalidateQueries({ queryKey: ['class-attendance', c.id] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const setAll = (status) => setMarks(prev => Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, { ...v, status }])))
  const members = data?.members || []

  return (
    <Panel title="Davomat" count={members.length} action={
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="date" className="input" style={{ height: 34, width: 160 }} value={date} max={todayISO()} onChange={e => setDate(e.target.value)} />
        {manage && <button className="btn btn-secondary btn-sm" onClick={() => setAll('present')}>Hammasi keldi</button>}
        {manage && <button className="btn btn-primary btn-sm" disabled={save.isPending} onClick={() => save.mutate()}>Saqlash</button>}
      </div>
    }>
      {members.length === 0 ? (
        <EmptyState small icon="calendar" title="A'zolar yo'q" />
      ) : (
        <div className="table-wrap" style={{ border: 'none' }}>
          <table className="table">
            <thead><tr><th>O'quvchi</th><th>{fmtDate(date)}</th><th>Izoh</th><th title="Keldi / Kechikdi / Sababli / Kelmadi">Jami (K/Ke/S/Y)</th></tr></thead>
            <tbody>
              {members.map(r => {
                const cur = marks[r.student.id] || { status: '', note: '' }
                const s = r.summary
                return (
                  <tr key={r.student.id}>
                    <td><div style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Avatar user={r.student} size={28} /> <span style={{ fontWeight: 560, fontSize: 13.5 }}>{r.student.display_name}</span></div></td>
                    <td>
                      {manage ? (
                        <div className="att-btns">
                          {Object.entries(ATTENDANCE).map(([k, v]) => (
                            <button key={k} type="button" className={`${v.tone} ${cur.status === k ? 'on' : ''}`}
                              onClick={() => setMarks(p => ({ ...p, [r.student.id]: { ...cur, status: k } }))}>{v.label}</button>
                          ))}
                        </div>
                      ) : (r.status ? <Pill tone={ATTENDANCE[r.status].tone}>{ATTENDANCE[r.status].label}</Pill> : <span className="text-muted">—</span>)}
                    </td>
                    <td>
                      {manage
                        ? <input className="input" style={{ height: 32, minWidth: 140 }} value={cur.note} onChange={e => setMarks(p => ({ ...p, [r.student.id]: { ...cur, note: e.target.value } }))} placeholder="Ixtiyoriy" />
                        : <span className="text-sm">{r.note}</span>}
                    </td>
                    <td className="font-mono text-sm">
                      <span style={{ color: 'var(--green-700)' }}>{s.present}</span> / <span style={{ color: 'var(--amber-600)' }}>{s.late}</span> / <span style={{ color: 'var(--blue-600)' }}>{s.excused}</span> / <span style={{ color: 'var(--red-600)' }}>{s.absent}</span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {data?.marked_dates?.length > 0 && (
        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-2)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="text-xs text-muted">Belgilangan kunlar:</span>
          {data.marked_dates.map(d => (
            <button key={d} className={`badge badge-${d === date ? 'green' : 'gray'}`} style={{ cursor: 'pointer', border: 'none' }} onClick={() => setDate(d)}>{fmtDate(d)}</button>
          ))}
        </div>
      )}
    </Panel>
  )
}

function GradebookTab({ c }) {
  const { data } = useQuery({
    queryKey: ['gradebook', c.id],
    queryFn: () => api.get(`/classrooms/${c.id}/gradebook/`).then(r => r.data),
  })
  if (!data) return <div className="text-muted" style={{ padding: 30 }}>Yuklanmoqda…</div>
  const exportCsv = () => downloadCsv(`${c.name}-baholar.csv`,
    ["O'quvchi", ...data.assignments.map(a => `${a.title} (${a.max_score})`), "O'rtacha %"],
    data.rows.map(r => [r.student.display_name, ...r.cells.map(x => x.score ?? (x.status === 'missing' ? 'topshirilmagan' : '')), r.average ?? '']))
  return (
    <Panel title="Baholar jurnali" action={<button className="btn btn-secondary btn-sm" onClick={exportCsv}><Icon name="download" size={13} /> Excel (CSV)</button>}>
      {data.assignments.length === 0 || data.rows.length === 0 ? (
        <EmptyState small icon="chart" title="Jurnal bo'sh" sub="Topshiriqlar va o'quvchilar paydo bo'lgach baholar shu yerda jamlanadi." />
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table gb-table">
            <thead>
              <tr>
                <th>O'quvchi</th>
                {data.assignments.map(a => <th key={a.id} title={a.title}><Link to={`/classes/${c.id}/a/${a.id}`}>{a.title}</Link><div className="text-xs text-muted">/{a.max_score}</div></th>)}
                <th>O'rtacha</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map(r => (
                <tr key={r.student.id}>
                  <td style={{ whiteSpace: 'nowrap', fontWeight: 560, fontSize: 13.5 }}>{r.student.display_name}</td>
                  {r.cells.map((x, i) => (
                    <td key={i} className="gb-cell">
                      {x.score !== null ? x.score
                        : x.status === 'submitted' ? <Pill tone="blue">tekshirish</Pill>
                          : x.status === 'missing' ? <span style={{ color: 'var(--red-600)' }}>✕</span>
                            : <span className="text-muted">·</span>}
                    </td>
                  ))}
                  <td>{r.average !== null ? <Pill tone={scoreTone(r.average)}>{Math.round(r.average)}%</Pill> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

function SettingsTab({ c }) {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const archive = useMutation({
    mutationFn: () => api.patch(`/classrooms/${c.id}/`, { is_archived: !c.is_archived }),
    onSuccess: () => { toast.success(c.is_archived ? 'Arxivdan chiqarildi' : 'Arxivlandi'); qc.invalidateQueries({ queryKey: ['classroom', String(c.id)] }); qc.invalidateQueries({ queryKey: ['classrooms'] }) },
  })
  const del = useMutation({
    mutationFn: () => api.delete(`/classrooms/${c.id}/`),
    onSuccess: () => { toast.success("O'chirildi"); qc.invalidateQueries({ queryKey: ['classrooms'] }); navigate('/classes') },
  })
  return (
    <div className="two-col" style={{ gridTemplateColumns: '3fr 2fr', alignItems: 'start' }}>
      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 17, marginTop: 0 }}>Ma'lumotlar</h3>
        <ClassForm initial={c} onClose={() => {}} onSaved={() => { qc.invalidateQueries({ queryKey: ['classroom', String(c.id)] }); qc.invalidateQueries({ queryKey: ['classrooms'] }) }} />
      </div>
      <div className="card" style={{ padding: 24 }}>
        <h3 style={{ fontSize: 17, marginTop: 0 }}>Boshqaruv</h3>
        <p className="text-sm text-muted">Arxivlangan sinfga yangi o'quvchi qo'shila olmaydi, lekin barcha ma'lumotlar saqlanadi.</p>
        <button className="btn btn-secondary btn-block" onClick={() => archive.mutate()}>
          <Icon name="folder" size={14} /> {c.is_archived ? 'Arxivdan chiqarish' : 'Arxivlash'}
        </button>
        <button className="btn btn-danger btn-block" style={{ marginTop: 10 }}
          onClick={() => { if (confirm("Sinf, barcha topshiriqlar, baholar va davomat butunlay o'chiriladi. Ishonchingiz komilmi?")) del.mutate() }}>
          <Icon name="trash" size={14} /> O'chirish
        </button>
      </div>
    </div>
  )
}

export default function ClassDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [tab, setTab] = useState('stream')
  const { data: c, isError } = useQuery({
    queryKey: ['classroom', id],
    queryFn: () => api.get(`/classrooms/${id}/`).then(r => r.data),
  })
  const leave = useMutation({
    mutationFn: () => api.post(`/classrooms/${id}/leave/`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['classrooms'] }); navigate('/classes') },
  })

  if (isError) {
    return <DashLayout kind={layoutKind(user.role)}><div className="panel"><EmptyState icon="lock" title="Sinf topilmadi" sub="Bu sinf mavjud emas yoki sizda unga kirish huquqi yo'q." action={<Link to="/classes" className="btn btn-primary btn-sm">Orqaga</Link>} /></div></DashLayout>
  }
  if (!c) return <DashLayout kind={layoutKind(user.role)}><div className="text-muted" style={{ padding: 40 }}>Yuklanmoqda…</div></DashLayout>

  const manage = c.my_role === 'teacher' || c.my_role === 'admin'
  const staff = manage || c.my_role === 'tutor'
  const tabs = [
    { value: 'stream', label: 'Lenta' },
    { value: 'members', label: c.edu_level === 'university' ? 'Talabalar' : "O'quvchilar", count: c.students_count },
    ...(staff ? [{ value: 'attendance', label: 'Davomat' }, { value: 'grades', label: 'Baholar jurnali' }] : []),
    ...(manage ? [{ value: 'settings', label: 'Sozlamalar' }] : []),
  ]

  return (
    <DashLayout kind={layoutKind(user.role)}>
      <style>{css}</style>
      <div style={{ marginBottom: 12 }}>
        <Link to="/classes" className="text-sm text-muted"><Icon name="arrowL" size={13} /> Barcha sinf va guruhlar</Link>
      </div>
      <div className="cls-hero fade-up" style={{ background: CLASS_COLORS[c.color] || CLASS_COLORS.green }}>
        <div className="text-xs" style={{ textTransform: 'uppercase', letterSpacing: '.1em', opacity: .85, marginBottom: 6 }}>
          {c.edu_level === 'university' ? '🎓 Universitet guruhi' : '🏫 Maktab sinfi'}{c.is_archived && ' · Arxivda'}
        </div>
        <h1>{c.name}</h1>
        <div className="meta">
          {c.subject && <span><Icon name="book" size={13} /> {c.subject}</span>}
          {c.grade && <span>{c.grade}-{c.edu_level === 'university' ? 'kurs' : 'sinf'}</span>}
          {c.institution && <span><Icon name="mapPin" size={13} /> {c.institution}{c.faculty ? `, ${c.faculty}` : ''}</span>}
          <span><Icon name="user" size={13} /> {c.teacher?.display_name}</span>
        </div>
        {c.code && (
          <div className="code">
            <div className="k">Sinf kodi</div>
            <div className="v">{c.code}</div>
          </div>
        )}
      </div>
      {c.description && <p className="text-sm" style={{ color: 'var(--text-2)', marginTop: -6, marginBottom: 16, whiteSpace: 'pre-wrap' }}>{c.description}</p>}

      <div className="table-toolbar">
        <SegTabs value={tab} onChange={setTab} items={tabs} />
        {c.my_role === 'student' && (
          <button className="btn btn-ghost btn-sm" onClick={() => { if (confirm("Sinfdan chiqasizmi?")) leave.mutate() }}>
            <Icon name="arrowL" size={13} /> Sinfdan chiqish
          </button>
        )}
      </div>

      {tab === 'stream' && <StreamTab c={c} manage={manage} />}
      {tab === 'members' && <MembersTab c={c} manage={manage} />}
      {tab === 'attendance' && staff && <AttendanceTab c={c} manage={manage} />}
      {tab === 'grades' && staff && <GradebookTab c={c} />}
      {tab === 'settings' && manage && <SettingsTab c={c} />}
    </DashLayout>
  )
}
