import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api, { absUrl } from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { Panel, EmptyState } from '../../components/Dash'
import { useAuth } from '../../store/auth'
import { AssignmentForm } from './ClassDetail'
import {
  ASSIGNMENT_KINDS, CLASS_COLORS, layoutKind, errMsg, fmtDateTime, Modal, Pill, Avatar, scoreTone, SegTabs,
} from '../../components/classroomUi'

const fileName = (url) => decodeURIComponent((url || '').split('/').pop() || 'fayl')

function Attachment({ url, link }) {
  if (!url && !link) return null
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
      {url && (
        <a href={absUrl(url)} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
          <Icon name="download" size={13} /> {fileName(url).slice(0, 40)}
        </a>
      )}
      {link && (
        <a href={link} target="_blank" rel="noreferrer noopener" className="btn btn-secondary btn-sm">
          <Icon name="link" size={13} /> Havolani ochish
        </a>
      )}
    </div>
  )
}

function StudentWork({ a }) {
  const qc = useQueryClient()
  const sub = a.my_submission
  const [editing, setEditing] = useState(!sub)
  const [text, setText] = useState(sub?.text || '')
  const [link, setLink] = useState(sub?.link || '')
  const [file, setFile] = useState(null)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['assignment', String(a.id)] }); qc.invalidateQueries({ queryKey: ['assignments'] }); qc.invalidateQueries({ queryKey: ['my-assignments'] }) }
  const submit = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      fd.append('text', text)
      fd.append('link', link)
      if (file) fd.append('file', file)
      return api.post(`/assignments/${a.id}/submit/`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    },
    onSuccess: () => { toast.success('Ish topshirildi'); setEditing(false); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const unsubmit = useMutation({
    mutationFn: () => api.post(`/assignments/${a.id}/unsubmit/`),
    onSuccess: () => { toast.success('Qaytarib olindi'); setEditing(true); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const overdue = a.due_at && new Date(a.due_at) < new Date()

  return (
    <div className="card" style={{ padding: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <h3 style={{ fontSize: 16, margin: 0 }}>Mening ishim</h3>
        {sub?.status === 'graded' ? <Pill tone={scoreTone(sub.percent)}>Baholandi</Pill>
          : sub ? <Pill tone="blue">Topshirildi{sub.is_late ? ' (kechikib)' : ''}</Pill>
            : overdue ? <Pill tone="red">Muddati o'tgan</Pill> : <Pill tone="gray">Bajarilmagan</Pill>}
      </div>

      {sub?.status === 'graded' && (
        <div style={{ background: 'var(--bg-soft)', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div className="font-mono" style={{ fontSize: 30, fontWeight: 700 }}>{sub.score}<span className="text-muted" style={{ fontSize: 16 }}>/{a.max_score}</span></div>
          {sub.feedback && <div className="text-sm" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}><b>O'qituvchi izohi:</b> {sub.feedback}</div>}
        </div>
      )}

      {sub && !editing ? (
        <>
          {sub.text && <div className="text-sm" style={{ whiteSpace: 'pre-wrap', marginBottom: 6 }}>{sub.text}</div>}
          <Attachment url={sub.file} link={sub.link} />
          <div className="text-xs text-muted" style={{ marginTop: 10 }}>Yuborilgan: {fmtDateTime(sub.submitted_at)}</div>
          {sub.status !== 'graded' && (
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}><Icon name="edit" size={13} /> Tahrirlash</button>
              <button className="btn btn-ghost btn-sm" onClick={() => unsubmit.mutate()}>Qaytarib olish</button>
            </div>
          )}
        </>
      ) : (
        <form onSubmit={e => { e.preventDefault(); submit.mutate() }}>
          <div className="field">
            <label className="label">Javob</label>
            <textarea className="textarea" rows={5} value={text} onChange={e => setText(e.target.value)} placeholder="Javobingizni yozing…" />
          </div>
          <div className="field">
            <label className="label">Havola (ixtiyoriy)</label>
            <input className="input" type="url" value={link} onChange={e => setLink(e.target.value)} placeholder="https://docs.google.com/…" />
          </div>
          <div className="field">
            <label className="label">Fayl {sub?.file && <span className="text-xs text-muted">(avvalgi fayl saqlanadi)</span>}</label>
            <input className="input" type="file" onChange={e => setFile(e.target.files?.[0] || null)} style={{ paddingTop: 8 }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {sub && <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Bekor qilish</button>}
            <button className="btn btn-primary btn-block" disabled={submit.isPending}>
              <Icon name="send" size={14} /> {submit.isPending ? 'Yuborilmoqda…' : 'Topshirish'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function GradeRow({ a, row, readOnly }) {
  const qc = useQueryClient()
  const s = row.submission
  const [score, setScore] = useState(s?.score ?? '')
  const [feedback, setFeedback] = useState(s?.feedback || '')
  const [open, setOpen] = useState(false)
  const grade = useMutation({
    mutationFn: () => api.post(`/assignments/${a.id}/grade/`, { student: row.student.id, score, feedback }),
    onSuccess: () => { toast.success('Baho saqlandi'); qc.invalidateQueries({ queryKey: ['submissions', a.id] }); qc.invalidateQueries({ queryKey: ['gradebook'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <>
      <tr>
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar user={row.student} size={30} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 13.5 }}>{row.student.display_name}</div>
              <div className="text-xs text-muted">{s ? fmtDateTime(s.submitted_at) : '—'}</div>
            </div>
          </div>
        </td>
        <td>
          {s?.status === 'graded' ? <Pill tone="green">Baholangan</Pill>
            : s?.text || s?.file || s?.link ? <Pill tone="blue">Topshirdi{s.is_late ? ' (kech)' : ''}</Pill>
              : <Pill tone="gray">Topshirmagan</Pill>}
        </td>
        <td>
          {(s?.text || s?.file || s?.link) ? (
            <button className="btn btn-ghost btn-sm" onClick={() => setOpen(o => !o)}>
              <Icon name={open ? 'chevU' : 'eye'} size={13} /> {open ? 'Yopish' : "Ko'rish"}
            </button>
          ) : <span className="text-muted">—</span>}
        </td>
        <td>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input className="input font-mono" type="number" min={0} max={a.max_score} value={score} disabled={readOnly}
              onChange={e => setScore(e.target.value)} style={{ width: 76, height: 32 }} />
            <span className="text-xs text-muted">/{a.max_score}</span>
          </div>
        </td>
        <td><input className="input" value={feedback} disabled={readOnly} onChange={e => setFeedback(e.target.value)} placeholder="Izoh" style={{ height: 32, minWidth: 160 }} /></td>
        <td>{!readOnly && <button className="btn btn-primary btn-sm" disabled={grade.isPending} onClick={() => grade.mutate()}>Saqlash</button>}</td>
      </tr>
      {open && s && (
        <tr>
          <td colSpan={6} style={{ background: 'var(--paper)' }}>
            {s.text && <div className="text-sm" style={{ whiteSpace: 'pre-wrap' }}>{s.text}</div>}
            <Attachment url={s.file} link={s.link} />
          </td>
        </tr>
      )}
    </>
  )
}

function Submissions({ a, readOnly }) {
  const [filter, setFilter] = useState('all')
  const { data: rows = [] } = useQuery({
    queryKey: ['submissions', a.id],
    queryFn: () => api.get(`/assignments/${a.id}/submissions/`).then(r => r.data),
  })
  const graded = rows.filter(r => r.submission?.status === 'graded')
  const list = rows.filter(r => filter === 'all'
    || (filter === 'todo' && r.submission && r.submission.status !== 'graded')
    || (filter === 'missing' && !r.submission)
    || (filter === 'graded' && r.submission?.status === 'graded'))
  return (
    <Panel title="Topshirilgan ishlar" action={
      <SegTabs value={filter} onChange={setFilter} items={[
        { value: 'all', label: 'Barchasi', count: rows.length },
        { value: 'todo', label: 'Tekshirish', count: rows.filter(r => r.submission && r.submission.status !== 'graded').length },
        { value: 'graded', label: 'Baholangan', count: graded.length },
        { value: 'missing', label: 'Topshirmagan', count: rows.filter(r => !r.submission).length },
      ]} />
    }>
      {list.length === 0 ? <EmptyState small icon="users" title="Ro'yxat bo'sh" /> : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>O'quvchi</th><th>Holat</th><th>Ish</th><th>Ball</th><th>Izoh</th><th></th></tr></thead>
            <tbody>{list.map(r => <GradeRow key={`${r.student.id}-${r.submission?.id || 0}`} a={a} row={r} readOnly={readOnly} />)}</tbody>
          </table>
        </div>
      )}
    </Panel>
  )
}

export default function AssignmentDetail() {
  const { id, aid } = useParams()
  const { user } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [edit, setEdit] = useState(false)
  const { data: a, isError } = useQuery({
    queryKey: ['assignment', aid],
    queryFn: () => api.get(`/assignments/${aid}/`).then(r => r.data),
  })
  const { data: c } = useQuery({
    queryKey: ['classroom', id],
    queryFn: () => api.get(`/classrooms/${id}/`).then(r => r.data),
  })
  const del = useMutation({
    mutationFn: () => api.delete(`/assignments/${aid}/`),
    onSuccess: () => { toast.success("O'chirildi"); qc.invalidateQueries({ queryKey: ['assignments'] }); navigate(`/classes/${id}`) },
  })

  const kind = layoutKind(user.role)
  if (isError) return <DashLayout kind={kind}><div className="panel"><EmptyState icon="lock" title="Topilmadi" /></div></DashLayout>
  if (!a || !c) return <DashLayout kind={kind}><div className="text-muted" style={{ padding: 40 }}>Yuklanmoqda…</div></DashLayout>

  const manage = c.my_role === 'teacher' || c.my_role === 'admin'
  const k = ASSIGNMENT_KINDS[a.kind] || ASSIGNMENT_KINDS.assignment
  const isTask = a.kind === 'assignment'

  return (
    <DashLayout kind={kind}>
      <div style={{ marginBottom: 12 }}>
        <Link to={`/classes/${id}`} className="text-sm text-muted"><Icon name="arrowL" size={13} /> {c.name}</Link>
      </div>
      <div className="two-col" style={{ gridTemplateColumns: isTask && c.my_role === 'student' ? '3fr 2fr' : '1fr', alignItems: 'start', marginBottom: 20 }}>
        <div className="card" style={{ padding: 26 }}>
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            <span style={{ width: 44, height: 44, borderRadius: 13, background: CLASS_COLORS[c.color], color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={k.icon} size={20} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={{ fontSize: 24, margin: '0 0 6px', letterSpacing: '-0.02em' }}>{a.title}</h1>
              <div className="text-sm text-muted">
                {k.label} · {a.created_by?.display_name} · {fmtDateTime(a.created_at)}
              </div>
              {isTask && (
                <div style={{ display: 'flex', gap: 16, marginTop: 10, flexWrap: 'wrap' }} className="text-sm">
                  <span><b>{a.max_score}</b> ball</span>
                  <span>Muddat: <b>{a.due_at ? fmtDateTime(a.due_at) : "Belgilanmagan"}</b></span>
                  {manage && <span>Topshirdi: <b>{a.submissions_count}</b> · Baholandi: <b>{a.graded_count}</b></span>}
                </div>
              )}
            </div>
            {manage && (
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="icon-btn" title="Tahrirlash" onClick={() => setEdit(true)}><Icon name="edit" size={15} /></button>
                <button className="icon-btn" title="O'chirish" onClick={() => { if (confirm("O'chirilsinmi? Barcha javoblar ham o'chadi.")) del.mutate() }}><Icon name="trash" size={15} /></button>
              </div>
            )}
          </div>
          {a.description && <div style={{ marginTop: 18, whiteSpace: 'pre-wrap', lineHeight: 1.65, color: 'var(--text-2)' }}>{a.description}</div>}
          <Attachment url={a.attachment} link={a.link} />
        </div>
        {isTask && c.my_role === 'student' && <StudentWork key={a.my_submission?.id || 'new'} a={a} />}
      </div>

      {isTask && (manage || c.my_role === 'tutor') && <Submissions a={a} readOnly={!manage} />}

      {edit && (
        <Modal title="Tahrirlash" onClose={() => setEdit(false)} width={600}>
          <AssignmentForm classroomId={c.id} initial={a} onClose={() => setEdit(false)} onSaved={() => {
            setEdit(false); qc.invalidateQueries({ queryKey: ['assignment', aid] }); qc.invalidateQueries({ queryKey: ['assignments'] })
          }} />
        </Modal>
      )}
    </DashLayout>
  )
}
