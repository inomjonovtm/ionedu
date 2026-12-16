import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { PageHead, Panel, EmptyState } from '../../components/Dash'
import { NOTE_KINDS, Modal, SegTabs, Pill, errMsg, fmtDate } from '../../components/classroomUi'

export function NoteForm({ initial, studentId, defaultKind = 'talk', onSaved, onClose }) {
  const [f, setF] = useState({
    student: initial?.student || studentId || '',
    kind: initial?.kind || defaultKind,
    title: initial?.title || '',
    text: initial?.text || '',
    status: initial?.status || 'open',
    follow_up: initial?.follow_up || '',
  })
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const { data: students = [] } = useQuery({
    queryKey: ['tutor-students', 'month'],
    queryFn: () => api.get('/tutor/students/?period=month').then(r => r.data),
    enabled: !studentId && !initial,
  })
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, student: Number(f.student), follow_up: f.follow_up || null }
      return initial?.id ? api.patch(`/tutor/notes/${initial.id}/`, body) : api.post('/tutor/notes/', body)
    },
    onSuccess: (r) => { toast.success('Saqlandi'); onSaved?.(r.data) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <form onSubmit={e => { e.preventDefault(); save.mutate() }}>
      {!studentId && !initial && (
        <div className="field">
          <label className="label">O'quvchi *</label>
          <select className="select" required value={f.student} onChange={e => set('student', e.target.value)}>
            <option value="">— Tanlang —</option>
            {students.map(s => <option key={s.id} value={s.id}>{s.display_name}{s.study_group ? ` (${s.study_group})` : ''}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label className="label">Turi</label>
        <SegTabs value={f.kind} onChange={v => set('kind', v)} items={Object.entries(NOTE_KINDS).map(([value, k]) => ({ value, label: k.label }))} />
      </div>
      <div className="field">
        <label className="label">Mavzu *</label>
        <input className="input" required value={f.title} onChange={e => set('title', e.target.value)}
          placeholder={f.kind === 'problem' ? "Masalan: Matematikadan orqada qolmoqda" : f.kind === 'parent' ? "Masalan: Onasi bilan telefon orqali suhbat" : "Masalan: O'qish rejasini muhokama qildik"} />
      </div>
      <div className="field">
        <label className="label">Batafsil</label>
        <textarea className="textarea" rows={4} value={f.text} onChange={e => set('text', e.target.value)}
          placeholder="Nima muhokama qilindi, qanday kelishildi, keyingi qadamlar…" />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label className="label">Keyingi uchrashuv / nazorat</label>
          <input className="input" type="date" value={f.follow_up || ''} onChange={e => set('follow_up', e.target.value)} />
        </div>
        <div className="field">
          <label className="label">Holat</label>
          <select className="select" value={f.status} onChange={e => set('status', e.target.value)}>
            <option value="open">Ochiq</option>
            <option value="resolved">Hal qilindi</option>
          </select>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Bekor qilish</button>
        <button className="btn btn-primary" disabled={save.isPending}>Saqlash</button>
      </div>
    </form>
  )
}

export function NoteList({ notes, showStudent = true, onEdit }) {
  const qc = useQueryClient()
  const toggle = useMutation({
    mutationFn: (n) => api.patch(`/tutor/notes/${n.id}/`, { status: n.status === 'open' ? 'resolved' : 'open' }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tutor-notes'] }); qc.invalidateQueries({ queryKey: ['tutor-student'] }) },
  })
  const del = useMutation({
    mutationFn: (id) => api.delete(`/tutor/notes/${id}/`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tutor-notes'] }); qc.invalidateQueries({ queryKey: ['tutor-student'] }) },
  })
  if (!notes.length) return <EmptyState small icon="pen" title="Qaydlar yo'q" sub="Suhbat, muammo yoki maslahatni yozib boring — hisobotlarda jamlanadi." />
  return notes.map(n => {
    const k = NOTE_KINDS[n.kind] || NOTE_KINDS.talk
    return (
      <div key={n.id} className="row-line" style={{ alignItems: 'flex-start' }}>
        <span className={`sc-ico tone-${k.tone}`} style={{ width: 32, height: 32, borderRadius: 10, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name={k.icon} size={15} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: 14, textDecoration: n.status === 'resolved' ? 'line-through' : 'none', color: n.status === 'resolved' ? 'var(--text-3)' : 'var(--text)' }}>{n.title}</span>
            <Pill tone={k.tone}>{k.label}</Pill>
            {n.follow_up && n.status === 'open' && <Pill tone="gray"><Icon name="clock" size={11} /> {fmtDate(n.follow_up)}</Pill>}
          </div>
          {n.text && <div className="text-sm" style={{ color: 'var(--text-2)', marginTop: 4, whiteSpace: 'pre-wrap' }}>{n.text}</div>}
          <div className="text-xs text-muted" style={{ marginTop: 4 }}>
            {showStudent && n.student_info && <><Link to={`/tutor/students/${n.student}`}>{n.student_info.display_name}</Link> · </>}
            {fmtDate(n.created_at)}{n.tutor && ` · ${n.tutor.display_name}`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 2 }}>
          <button className="icon-btn" title={n.status === 'open' ? 'Hal qilindi deb belgilash' : 'Qayta ochish'} onClick={() => toggle.mutate(n)}>
            <Icon name={n.status === 'open' ? 'check' : 'rotate'} size={15} />
          </button>
          {onEdit && <button className="icon-btn" title="Tahrirlash" onClick={() => onEdit(n)}><Icon name="edit" size={15} /></button>}
          <button className="icon-btn" title="O'chirish" onClick={() => { if (confirm("Qayd o'chirilsinmi?")) del.mutate(n.id) }}><Icon name="trash" size={15} /></button>
        </div>
      </div>
    )
  })
}

export default function TutorNotes() {
  const [params] = useSearchParams()
  const qc = useQueryClient()
  const [kind, setKind] = useState('')
  const [status, setStatus] = useState('')
  const [modal, setModal] = useState(params.get('new') === '1' ? {} : null)
  const { data: notes = [] } = useQuery({
    queryKey: ['tutor-notes', status],
    queryFn: () => api.get(`/tutor/notes/${status ? `?status=${status}` : ''}`).then(r => r.data),
  })
  const list = kind ? notes.filter(n => n.kind === kind) : notes
  const close = () => setModal(null)
  const saved = () => { close(); qc.invalidateQueries({ queryKey: ['tutor-notes'] }); qc.invalidateQueries({ queryKey: ['tutor-overview'] }) }

  return (
    <DashLayout kind="tutor">
      <PageHead title="Individual ishlash" sub="Suhbatlar, aniqlangan muammolar, berilgan maslahatlar va ota-onalar bilan aloqa tarixi">
        <button className="btn btn-primary" onClick={() => setModal({})}><Icon name="plus" size={15} /> Yangi qayd</button>
      </PageHead>
      <div className="kpi-grid">
        {Object.entries(NOTE_KINDS).map(([k, v], i) => (
          <button key={k} type="button" className={`stat-card fade-up-d${i + 1}`} style={{ textAlign: 'left', cursor: 'pointer', outline: kind === k ? '2px solid var(--green-600)' : 'none' }} onClick={() => setKind(kind === k ? '' : k)}>
            <div className="sc-top"><span className="sc-label">{v.label}</span><span className={`sc-ico tone-${v.tone}`}><Icon name={v.icon} size={15} /></span></div>
            <div className="sc-value">{notes.filter(n => n.kind === k).length}</div>
          </button>
        ))}
      </div>
      <div className="table-toolbar">
        <SegTabs value={status} onChange={setStatus} items={[
          { value: '', label: 'Barchasi' }, { value: 'open', label: 'Ochiq' }, { value: 'resolved', label: 'Hal qilingan' },
        ]} />
        {kind && <button className="btn btn-ghost btn-sm" onClick={() => setKind('')}><Icon name="x" size={13} /> {NOTE_KINDS[kind].label}</button>}
      </div>
      <Panel title="Qaydlar" count={list.length}>
        <NoteList notes={list} onEdit={(n) => setModal(n)} />
      </Panel>
      {modal && (
        <Modal title={modal.id ? 'Qaydni tahrirlash' : 'Yangi qayd'} onClose={close} width={580}>
          <NoteForm initial={modal.id ? modal : null} defaultKind={kind || 'talk'} onClose={close} onSaved={saved} />
        </Modal>
      )}
    </DashLayout>
  )
}
