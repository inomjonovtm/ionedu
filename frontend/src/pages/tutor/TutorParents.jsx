import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import FilterBar from '../../components/FilterBar'
import { PageHead, Panel, EmptyState } from '../../components/Dash'
import { NoteForm, NoteList } from './TutorNotes'
import { Avatar, Pill, Modal, pct, studentEduLine } from '../../components/classroomUi'

/** Ota-onaga yuboriladigan tayyor xabar matni (SMS / Telegram uchun nusxalanadi) */
function parentMessage(s) {
  const m = s.metrics
  const lines = [
    `Hurmatli ${s.parent_name || 'ota-ona'}!`,
    `Farzandingiz ${s.display_name} bo'yicha oxirgi oy ma'lumotlari:`,
    `• Davomat: ${pct(m.attendance.rate)} (${m.attendance.absent} marta kelmagan)`,
    `• O'zlashtirish: ${pct(m.avg_score)}`,
    m.missing ? `• Bajarilmagan topshiriqlar: ${m.missing} ta` : null,
    m.risk ? "Iltimos, farzandingiz bilan suhbatlashing yoki tyutor bilan bog'laning." : "Farzandingiz ko'rsatkichlari me'yorda. Rahmat!",
  ]
  return lines.filter(Boolean).join('\n')
}

export default function TutorParents() {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const [modal, setModal] = useState(null)
  const { data: rows = [] } = useQuery({
    queryKey: ['tutor-students', 'month'],
    queryFn: () => api.get('/tutor/students/?period=month').then(r => r.data),
  })
  const { data: notes = [] } = useQuery({
    queryKey: ['tutor-notes', 'parent'],
    queryFn: () => api.get('/tutor/notes/?kind=parent').then(r => r.data),
  })
  const list = rows.filter(s => !q.trim() || `${s.display_name} ${s.parent_name} ${s.parent_phone}`.toLowerCase().includes(q.toLowerCase()))
  const noContact = rows.filter(s => !s.parent_phone).length

  return (
    <DashLayout kind="tutor">
      <PageHead title="Ota-onalar bilan aloqa" sub="Kontaktlar, tayyor xabar matnlari va suhbatlar tarixi" />
      {noContact > 0 && (
        <div className="card" style={{ padding: '12px 18px', marginBottom: 16, background: 'var(--amber-50)', borderColor: '#F2E8D4' }}>
          <span className="text-sm"><b>{noContact}</b> ta o'quvchining ota-ona telefoni kiritilmagan — o'quvchi kartochkasidan qo'shing.</span>
        </div>
      )}
      <FilterBar search={q} onSearch={setQ} placeholder="O'quvchi yoki ota-ona ismi…" count={list.length} />
      <div className="two-col" style={{ gridTemplateColumns: '3fr 2fr', alignItems: 'start' }}>
        <Panel title="Kontaktlar" count={list.length}>
          {list.length === 0 ? <EmptyState small icon="phone" title="O'quvchilar yo'q" /> : list.map(s => (
            <div key={s.id} className="row-line">
              <Avatar user={s} tone={s.metrics.risk ? 'rose' : 'blue'} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Link to={`/tutor/students/${s.id}`} style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{s.display_name}</Link>
                <div className="text-xs text-muted">{s.parent_name || 'Ota-ona kiritilmagan'}{s.parent_phone ? ` · ${s.parent_phone}` : ''} · {studentEduLine(s)}</div>
              </div>
              {s.metrics.risk && <Pill tone="red">Xavf</Pill>}
              <div style={{ display: 'flex', gap: 2 }}>
                {s.parent_phone && <a href={`tel:${s.parent_phone}`} className="icon-btn" title="Qo'ng'iroq"><Icon name="phone" size={15} /></a>}
                <button className="icon-btn" title="Xabar matnini nusxalash" onClick={() => { navigator.clipboard?.writeText(parentMessage(s)); toast.success('Xabar matni nusxalandi — SMS yoki Telegramga joylang') }}>
                  <Icon name="send" size={15} />
                </button>
                <button className="icon-btn" title="Aloqani qayd etish" onClick={() => setModal(s)}><Icon name="pen" size={15} /></button>
              </div>
            </div>
          ))}
        </Panel>
        <Panel title="Aloqalar tarixi" count={notes.length}>
          <NoteList notes={notes} />
        </Panel>
      </div>
      {modal && (
        <Modal title={`Ota-ona bilan aloqa — ${modal.display_name}`} onClose={() => setModal(null)} width={580}>
          <NoteForm studentId={modal.id} defaultKind="parent" onClose={() => setModal(null)}
            onSaved={() => { setModal(null); qc.invalidateQueries({ queryKey: ['tutor-notes'] }) }} />
        </Modal>
      )}
    </DashLayout>
  )
}
