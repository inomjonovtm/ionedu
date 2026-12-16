import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { Panel, EmptyState, StatCard } from '../../components/Dash'
import { NoteForm, NoteList } from './TutorNotes'
import {
  ATTENDANCE, APPEAL_STATUS, CLASS_COLORS, Avatar, Pill, MiniBar, Modal, SegTabs,
  fmtDate, pct, scoreTone, studentEduLine, errMsg,
} from '../../components/classroomUi'

function ParentCard({ s }) {
  const qc = useQueryClient()
  const [edit, setEdit] = useState(false)
  const [f, setF] = useState({ parent_name: s.parent_name || '', parent_phone: s.parent_phone || '', study_group: s.study_group || '' })
  const save = useMutation({
    mutationFn: () => api.patch(`/tutor/students/${s.id}/`, f),
    onSuccess: () => { toast.success('Saqlandi'); setEdit(false); qc.invalidateQueries({ queryKey: ['tutor-student', String(s.id)] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <div className="card" style={{ padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ fontWeight: 600 }}>Ota-ona / vasiy</div>
        <button className="icon-btn" onClick={() => setEdit(e => !e)} title="Tahrirlash"><Icon name={edit ? 'x' : 'edit'} size={14} /></button>
      </div>
      {edit ? (
        <form onSubmit={e => { e.preventDefault(); save.mutate() }}>
          <input className="input" style={{ marginBottom: 8 }} value={f.parent_name} onChange={e => setF({ ...f, parent_name: e.target.value })} placeholder="F.I.Sh." />
          <input className="input" style={{ marginBottom: 8 }} value={f.parent_phone} onChange={e => setF({ ...f, parent_phone: e.target.value })} placeholder="+998 90 123 45 67" />
          <input className="input" style={{ marginBottom: 8 }} value={f.study_group} onChange={e => setF({ ...f, study_group: e.target.value })} placeholder="Sinf / guruh (9-A, 211)" />
          <button className="btn btn-primary btn-sm">Saqlash</button>
        </form>
      ) : s.parent_name || s.parent_phone ? (
        <>
          <div style={{ fontSize: 14 }}>{s.parent_name || '—'}</div>
          {s.parent_phone && <a href={`tel:${s.parent_phone}`} className="btn btn-secondary btn-sm" style={{ marginTop: 10 }}><Icon name="phone" size={13} /> {s.parent_phone}</a>}
        </>
      ) : <div className="text-sm text-muted">Kontakt kiritilmagan</div>}
    </div>
  )
}

export default function TutorStudentDetail() {
  const { id } = useParams()
  const [tab, setTab] = useState('overview')
  const [noteModal, setNoteModal] = useState(null)
  const qc = useQueryClient()
  const { data: s, isError } = useQuery({
    queryKey: ['tutor-student', id],
    queryFn: () => api.get(`/tutor/students/${id}/`).then(r => r.data),
  })

  if (isError) return <DashLayout kind="tutor"><div className="panel"><EmptyState icon="lock" title="O'quvchi topilmadi" sub="Bu o'quvchi sizga biriktirilmagan." action={<Link to="/tutor/students" className="btn btn-primary btn-sm">Orqaga</Link>} /></div></DashLayout>
  if (!s) return <DashLayout kind="tutor"><div className="text-muted" style={{ padding: 40 }}>Yuklanmoqda…</div></DashLayout>

  const m = s.metrics
  const mm = s.metrics_month
  const closeNote = () => setNoteModal(null)

  return (
    <DashLayout kind="tutor">
      <div style={{ marginBottom: 12 }}>
        <Link to="/tutor/students" className="text-sm text-muted"><Icon name="arrowL" size={13} /> Mening o'quvchilarim</Link>
      </div>

      <div className="two-col" style={{ gridTemplateColumns: '2fr 1fr', alignItems: 'stretch', marginBottom: 20 }}>
        <div className="card" style={{ padding: 22, display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
          <Avatar user={s} size={64} tone={m.risk ? 'rose' : 'blue'} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <h1 style={{ fontSize: 24, margin: 0, letterSpacing: '-0.02em' }}>{s.display_name}</h1>
            <div className="text-sm text-muted" style={{ marginTop: 4 }}>{studentEduLine(s)}</div>
            <div className="text-sm text-muted" style={{ marginTop: 2 }}>
              {[s.email, s.phone, s.region && `${s.region}${s.district ? ', ' + s.district : ''}`, s.birth_year && `${s.birth_year}-yil`].filter(Boolean).join(' · ')}
            </div>
            {m.risk && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>{m.risk_reasons.map(r => <Pill key={r} tone="red">{r}</Pill>)}</div>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link to={`/messages?to=${s.id}`} className="btn btn-secondary btn-sm"><Icon name="comment" size={13} /> Xabar</Link>
            <button className="btn btn-primary btn-sm" onClick={() => setNoteModal({ kind: 'talk' })}><Icon name="pen" size={13} /> Qayd</button>
          </div>
        </div>
        <ParentCard s={s} />
      </div>

      <div className="kpi-grid">
        <StatCard icon="calendar" value={pct(m.attendance.rate)} label="Davomat" hint={`Oxirgi oy: ${pct(mm.attendance.rate)} · ${m.attendance.absent} qoldirish`} tone="green" delay={0} />
        <StatCard icon="chart" value={pct(m.avg_score)} label="Topshiriqlar bahosi" hint={`${m.graded} ta baholangan · ${m.missing} qarzdorlik`} tone="blue" delay={1} />
        <StatCard icon="fileText" value={pct(m.tests_avg)} label="Test natijalari" hint={`${m.tests_count} ta urinish`} tone="amber" delay={2} />
        <StatCard icon="book" value={pct(m.course_progress)} label="Kurslar jarayoni" hint={`${m.courses} ta kurs · ${m.classes} sinf/guruh`} tone="gray" delay={3} />
      </div>

      <div className="table-toolbar">
        <SegTabs value={tab} onChange={setTab} items={[
          { value: 'overview', label: 'Umumiy' },
          { value: 'attendance', label: 'Davomat', count: s.attendance.length },
          { value: 'grades', label: 'Baholar', count: s.submissions.length + s.tests.length },
          { value: 'notes', label: 'Individual ishlash', count: s.notes.length },
          { value: 'appeals', label: 'Murojaatlar', count: s.appeals.length },
        ]} />
      </div>

      {tab === 'overview' && (
        <div className="two-col">
          <Panel title="Sinf va guruhlari" count={s.classes.length}>
            {s.classes.length === 0 ? <EmptyState small icon="grad" title="Hech qaysi sinfda emas" /> : s.classes.map(c => (
              <div key={c.id} className="row-line">
                <span style={{ width: 10, height: 34, borderRadius: 4, background: CLASS_COLORS[c.color] }} />
                <Link to={`/classes/${c.id}`} style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{c.name}</div>
                  <div className="text-xs text-muted">{c.subject} · {c.teacher}</div>
                </Link>
                <Link to={`/messages?to=${c.teacher_id}`} className="icon-btn" title="O'qituvchiga yozish"><Icon name="comment" size={14} /></Link>
              </div>
            ))}
          </Panel>
          <Panel title="Onlayn kurslar" count={s.courses.length}>
            {s.courses.length === 0 ? <EmptyState small icon="book" title="Kurslarga yozilmagan" /> : s.courses.map(c => (
              <div key={c.id} className="row-line">
                <div style={{ flex: 1, fontSize: 13.5, fontWeight: 560 }}>{c.title}</div>
                <MiniBar value={c.progress} />
              </div>
            ))}
          </Panel>
        </div>
      )}

      {tab === 'attendance' && (
        <Panel title="Davomat tarixi">
          {s.attendance.length === 0 ? <EmptyState small icon="calendar" title="Davomat yozuvlari yo'q" /> : (
            <table className="table">
              <thead><tr><th>Sana</th><th>Sinf / guruh</th><th>Holat</th><th>Izoh</th></tr></thead>
              <tbody>{s.attendance.map(a => (
                <tr key={a.id}>
                  <td className="font-mono text-sm">{fmtDate(a.date)}</td>
                  <td className="text-sm">{a.classroom_name}</td>
                  <td><Pill tone={ATTENDANCE[a.status].tone}>{ATTENDANCE[a.status].label}</Pill></td>
                  <td className="text-sm text-muted">{a.note}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Panel>
      )}

      {tab === 'grades' && (
        <div className="two-col">
          <Panel title="Topshiriqlar">
            {s.submissions.length === 0 ? <EmptyState small icon="fileText" title="Topshiriqlar yo'q" /> : s.submissions.map(x => (
              <Link key={x.id} to={`/classes/${x.classroom_id}/a/${x.assignment}`} className="row-line">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 560, color: 'var(--text)' }}>{x.assignment_title}</div>
                  <div className="text-xs text-muted">{fmtDate(x.submitted_at)}{x.is_late ? ' · kechikkan' : ''}</div>
                </div>
                {x.score !== null ? <Pill tone={scoreTone(x.percent)}>{x.score}/{x.max_score}</Pill> : <Pill tone="gray">Tekshirilmagan</Pill>}
              </Link>
            ))}
          </Panel>
          <Panel title="Test natijalari">
            {s.tests.length === 0 ? <EmptyState small icon="fileText" title="Testlar topshirilmagan" /> : s.tests.map(t => (
              <div key={t.id} className="row-line">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 560 }}>{t.title}</div>
                  <div className="text-xs text-muted">{fmtDate(t.finished_at)}</div>
                </div>
                <Pill tone={t.passed ? 'green' : 'red'}>{Math.round(t.score_percent)}%</Pill>
              </div>
            ))}
          </Panel>
        </div>
      )}

      {tab === 'notes' && (
        <Panel title="Individual ishlash" action={<button className="btn btn-primary btn-sm" onClick={() => setNoteModal({ kind: 'talk' })}><Icon name="plus" size={13} /> Qayd</button>}>
          <NoteList notes={s.notes} showStudent={false} onEdit={(n) => setNoteModal(n)} />
        </Panel>
      )}

      {tab === 'appeals' && (
        <Panel title="O'quvchining murojaatlari">
          {s.appeals.length === 0 ? <EmptyState small icon="message" title="Murojaatlar yo'q" /> : s.appeals.map(a => (
            <Link key={a.id} to="/appeals?box=inbox" className="row-line">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>{a.subject}</div>
                <div className="text-xs text-muted">{fmtDate(a.created_at)}</div>
              </div>
              <Pill tone={APPEAL_STATUS[a.status].tone}>{APPEAL_STATUS[a.status].label}</Pill>
            </Link>
          ))}
        </Panel>
      )}

      {noteModal && (
        <Modal title={noteModal.id ? 'Qaydni tahrirlash' : `Yangi qayd — ${s.display_name}`} onClose={closeNote} width={580}>
          <NoteForm initial={noteModal.id ? noteModal : null} studentId={s.id} defaultKind={noteModal.kind} onClose={closeNote}
            onSaved={() => { closeNote(); qc.invalidateQueries({ queryKey: ['tutor-student', id] }) }} />
        </Modal>
      )}
    </DashLayout>
  )
}
