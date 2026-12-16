import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../api/client'
import DashLayout from '../components/DashLayout'
import Icon from '../components/Icon'
import { PageHead, Panel, EmptyState } from '../components/Dash'
import { useAuth } from '../store/auth'
import {
  APPEAL_STATUS, APPEAL_CATEGORY, APPEAL_TARGET, layoutKind, errMsg, fmtDateTime,
  Modal, SegTabs, Pill, Avatar, ROLE_LABEL,
} from '../components/classroomUi'

function NewAppeal({ onClose }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const { data: rec } = useQuery({
    queryKey: ['appeal-recipients'],
    queryFn: () => api.get('/appeals/recipients/').then(r => r.data),
  })
  const isStudent = user.role === 'student'
  const [f, setF] = useState({ target: isStudent ? 'tutor' : 'admin', recipient_id: '', category: 'problem', subject: '', text: '' })
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const send = useMutation({
    mutationFn: () => api.post('/appeals/', { ...f, recipient_id: f.recipient_id ? Number(f.recipient_id) : null }),
    onSuccess: () => { toast.success('Murojaat yuborildi'); qc.invalidateQueries({ queryKey: ['appeals'] }); onClose() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const targets = isStudent ? ['tutor', 'teacher', 'admin'] : ['admin']
  const options = f.target === 'tutor' ? rec?.tutors : f.target === 'teacher' ? rec?.teachers : null
  return (
    <form onSubmit={e => { e.preventDefault(); send.mutate() }}>
      <div className="field">
        <label className="label">Kimga</label>
        <SegTabs value={f.target} onChange={v => { set('target', v); set('recipient_id', '') }} items={targets.map(t => ({ value: t, label: APPEAL_TARGET[t] }))} />
      </div>
      {options && (
        <div className="field">
          <label className="label">{f.target === 'tutor' ? 'Tyutor' : "O'qituvchi"}</label>
          {options.length === 0 ? (
            <div className="text-sm" style={{ color: 'var(--red-600)' }}>
              {f.target === 'tutor' ? "Sizga hali tyutor biriktirilmagan. Ma'muriyatga yozishingiz mumkin." : "Siz hech qaysi sinfga a'zo emassiz."}
            </div>
          ) : (
            <select className="select" required={f.target === 'teacher'} value={f.recipient_id} onChange={e => set('recipient_id', e.target.value)}>
              {f.target === 'tutor' && <option value="">Mening tyutorim</option>}
              {f.target === 'teacher' && <option value="">— Tanlang —</option>}
              {options.map(u => <option key={u.id} value={u.id}>{u.display_name}</option>)}
            </select>
          )}
        </div>
      )}
      <div className="field">
        <label className="label">Turi</label>
        <SegTabs value={f.category} onChange={v => set('category', v)} items={Object.entries(APPEAL_CATEGORY).map(([value, label]) => ({ value, label }))} />
      </div>
      <div className="field">
        <label className="label">Mavzu *</label>
        <input className="input" required maxLength={200} value={f.subject} onChange={e => set('subject', e.target.value)} />
      </div>
      <div className="field">
        <label className="label">Matn *</label>
        <textarea className="textarea" required rows={5} value={f.text} onChange={e => set('text', e.target.value)} placeholder="Muammo yoki taklifingizni batafsil yozing…" />
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Bekor qilish</button>
        <button className="btn btn-primary" disabled={send.isPending || (options && options.length === 0)}><Icon name="send" size={14} /> Yuborish</button>
      </div>
    </form>
  )
}

function AppealCard({ a, inbox }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [resp, setResp] = useState(a.response || '')
  const respond = useMutation({
    mutationFn: (status) => api.post(`/appeals/${a.id}/respond/`, { response: resp, status }),
    onSuccess: () => { toast.success('Saqlandi'); qc.invalidateQueries({ queryKey: ['appeals'] }); qc.invalidateQueries({ queryKey: ['unread-counts'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  const st = APPEAL_STATUS[a.status]
  const who = inbox ? a.author : a.recipient
  return (
    <div className="row-line" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 8, cursor: 'pointer' }} onClick={() => !open && setOpen(true)}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%' }}>
        {who ? <Avatar user={who} size={30} /> : <span className="sc-ico tone-amber" style={{ width: 30, height: 30, borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="shield" size={14} /></span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>{a.subject}</div>
          <div className="text-xs text-muted">
            {inbox ? `${a.author.display_name} (${ROLE_LABEL[a.author.role] || ''})` : `→ ${a.recipient?.display_name || APPEAL_TARGET[a.target]}`}
            {' · '}{APPEAL_CATEGORY[a.category]} · {fmtDateTime(a.created_at)}
          </div>
        </div>
        <Pill tone={st.tone}>{st.label}</Pill>
        <button className="icon-btn" onClick={e => { e.stopPropagation(); setOpen(o => !o) }}><Icon name={open ? 'chevU' : 'chevD'} size={15} /></button>
      </div>
      {open && (
        <div style={{ width: '100%', paddingLeft: 40 }} onClick={e => e.stopPropagation()}>
          <div className="text-sm" style={{ whiteSpace: 'pre-wrap', color: 'var(--text-2)' }}>{a.text}</div>
          {a.response && !inbox && (
            <div style={{ marginTop: 12, background: 'var(--green-50)', borderRadius: 12, padding: 14 }}>
              <div className="text-xs" style={{ fontWeight: 600, color: 'var(--green-800)', marginBottom: 4 }}>
                Javob — {a.responded_by?.display_name} · {fmtDateTime(a.responded_at)}
              </div>
              <div className="text-sm" style={{ whiteSpace: 'pre-wrap' }}>{a.response}</div>
            </div>
          )}
          {inbox && (
            <div style={{ marginTop: 12 }}>
              <textarea className="textarea" rows={3} value={resp} onChange={e => setResp(e.target.value)} placeholder="Javobingiz…" />
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-secondary btn-sm" disabled={respond.isPending} onClick={() => respond.mutate('in_progress')}>Ko'rib chiqilmoqda</button>
                <button className="btn btn-primary btn-sm" disabled={respond.isPending} onClick={() => respond.mutate('resolved')}><Icon name="check" size={13} /> Javob berish va yopish</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function Appeals() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const canReceive = user.role !== 'student'
  const box = canReceive ? (params.get('box') || 'inbox') : 'sent'
  const [status, setStatus] = useState('')
  const [modal, setModal] = useState(false)
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['appeals', box, status],
    queryFn: () => api.get(`/appeals/?box=${box}${status ? `&status=${status}` : ''}`).then(r => r.data),
  })

  return (
    <DashLayout kind={layoutKind(user.role)}>
      <PageHead title="Murojaatlar"
        sub={user.role === 'student'
          ? "Muammo, taklif yoki savolingizni tyutor, o'qituvchi yoki ma'muriyatga yuboring"
          : "O'quvchilardan kelgan murojaatlar va ma'muriyatga yuborganlaringiz"}>
        <button className="btn btn-primary" onClick={() => setModal(true)}><Icon name="plus" size={15} /> Yangi murojaat</button>
      </PageHead>
      <div className="table-toolbar">
        {canReceive ? (
          <SegTabs value={box} onChange={v => setParams({ box: v })} items={[
            { value: 'inbox', label: 'Kelganlar' }, { value: 'sent', label: 'Yuborganlarim' },
          ]} />
        ) : <span />}
        <SegTabs value={status} onChange={setStatus} items={[
          { value: '', label: 'Barchasi' }, ...Object.entries(APPEAL_STATUS).map(([value, s]) => ({ value, label: s.label })),
        ]} />
      </div>
      <Panel title={box === 'inbox' ? 'Kelgan murojaatlar' : 'Mening murojaatlarim'} count={items.length}>
        {isLoading ? <div className="text-muted" style={{ padding: 30 }}>Yuklanmoqda…</div>
          : items.length === 0 ? <EmptyState icon="message" title="Murojaatlar yo'q" sub={box === 'sent' ? "Muammo yoki taklif bo'lsa — «Yangi murojaat» tugmasini bosing." : ''} />
            : items.map(a => <AppealCard key={a.id} a={a} inbox={box === 'inbox'} />)}
      </Panel>
      {modal && <Modal title="Yangi murojaat" onClose={() => setModal(false)} width={560}><NewAppeal onClose={() => setModal(false)} /></Modal>}
    </DashLayout>
  )
}
