import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import { useAuth } from '../../store/auth'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import FilterBar from '../../components/FilterBar'
import { PageHead, Panel, EmptyState } from '../../components/Dash'
import {
  Avatar, Pill, MiniBar, Modal, SegTabs, errMsg, studentEduLine,
} from '../../components/classroomUi'

function AttachModal({ onClose }) {
  const qc = useQueryClient()
  const [q, setQ] = useState('')
  const { data: found = [], isFetching } = useQuery({
    queryKey: ['tutor-search', q],
    queryFn: () => api.get(`/tutor/search-students/?q=${encodeURIComponent(q)}`).then(r => r.data),
    enabled: q.trim().length >= 2,
  })
  const attach = useMutation({
    mutationFn: (id) => api.post('/tutor/students/', { student_id: id }),
    onSuccess: () => { toast.success('Biriktirildi'); qc.invalidateQueries({ queryKey: ['tutor-students'] }); qc.invalidateQueries({ queryKey: ['tutor-search'] }); qc.invalidateQueries({ queryKey: ['tutor-overview'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <Modal title="O'quvchi biriktirish" onClose={onClose} width={560}>
      <input className="input" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Ism, email yoki maktab bo'yicha qidiring…" />
      <div style={{ marginTop: 12, maxHeight: 380, overflowY: 'auto' }}>
        {q.trim().length < 2 ? <p className="text-sm text-muted">Kamida 2 ta harf kiriting.</p>
          : isFetching ? <p className="text-sm text-muted">Qidirilmoqda…</p>
            : found.length === 0 ? <p className="text-sm text-muted">Hech kim topilmadi.</p>
              : found.map(s => (
                <div key={s.id} className="row-line" style={{ padding: '10px 4px' }}>
                  <Avatar user={s} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13.5 }}>{s.display_name}</div>
                    <div className="text-xs text-muted">{s.email} · {studentEduLine(s)}</div>
                  </div>
                  {s.is_mine ? <Pill tone="green">Biriktirilgan</Pill>
                    : <button className="btn btn-primary btn-sm" disabled={attach.isPending} onClick={() => attach.mutate(s.id)}>Biriktirish</button>}
                </div>
              ))}
      </div>
    </Modal>
  )
}

export default function TutorStudents() {
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [level, setLevel] = useState('all')
  const [risk, setRisk] = useState(params.get('risk') === '1')
  const [period, setPeriod] = useState('month')
  const [attachOpen, setAttachOpen] = useState(false)
  const qc = useQueryClient()
  // Admin barcha o'quvchilarni ko'radi — biriktirish/ajratish tyutorning o'zi uchun
  const isAdmin = useAuth(st => st.user?.role === 'admin')

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['tutor-students', period],
    queryFn: () => api.get(`/tutor/students/?period=${period}`).then(r => r.data),
  })
  const detach = useMutation({
    mutationFn: (id) => api.delete(`/tutor/students/${id}/`),
    onSuccess: () => { toast.success('Ajratildi'); qc.invalidateQueries({ queryKey: ['tutor-students'] }) },
  })

  const list = rows.filter(s =>
    (level === 'all' || (s.edu_level || 'school') === level)
    && (!risk || s.metrics.risk)
    && (!q.trim() || `${s.display_name} ${s.email} ${s.school} ${s.study_group}`.toLowerCase().includes(q.trim().toLowerCase())))

  return (
    <DashLayout kind="tutor">
      <PageHead title="Mening o'quvchilarim" sub="Biriktirilgan o'quvchilar, ularning davomati, o'zlashtirishi va faolligi">
        {!isAdmin && <button className="btn btn-primary" onClick={() => setAttachOpen(true)}><Icon name="userPlus" size={15} /> Biriktirish</button>}
      </PageHead>

      <div className="table-toolbar">
        <SegTabs value={level} onChange={setLevel} items={[
          { value: 'all', label: 'Barchasi', count: rows.length },
          { value: 'school', label: '🏫 Maktab', count: rows.filter(s => (s.edu_level || 'school') === 'school').length },
          { value: 'university', label: '🎓 Universitet', count: rows.filter(s => s.edu_level === 'university').length },
        ]} />
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <label className="checkbox text-sm"><input type="checkbox" checked={risk} onChange={e => setRisk(e.target.checked)} /> Faqat xavf ostidagilar</label>
          <select className="select" style={{ height: 36, width: 150 }} value={period} onChange={e => setPeriod(e.target.value)}>
            <option value="week">Oxirgi hafta</option>
            <option value="month">Oxirgi oy</option>
            <option value="quarter">Chorak</option>
            <option value="year">Yil</option>
          </select>
        </div>
      </div>
      <FilterBar search={q} onSearch={setQ} placeholder="Ism, email, maktab yoki guruh…" count={list.length} />

      <Panel title="O'quvchilar" count={list.length}>
        {isLoading ? <div className="text-muted" style={{ padding: 30 }}>Yuklanmoqda…</div>
          : list.length === 0 ? (
            <EmptyState icon="users" title={rows.length ? 'Hech narsa topilmadi' : "Hali o'quvchi biriktirilmagan"}
              sub={rows.length ? "Filtrlarni o'zgartiring." : "«Biriktirish» tugmasi orqali o'quvchilarni qo'shing."}
              action={!rows.length && <button className="btn btn-primary btn-sm" onClick={() => setAttachOpen(true)}>Biriktirish</button>} />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead><tr><th>O'quvchi</th><th>Davomat</th><th>O'zlashtirish</th><th>Testlar</th><th>Qarzdorlik</th><th>Holat</th><th></th></tr></thead>
                <tbody>
                  {list.map(s => {
                    const m = s.metrics
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link to={`/tutor/students/${s.id}`} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <Avatar user={s} tone={m.risk ? 'rose' : 'blue'} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{s.display_name}</div>
                              <div className="text-xs text-muted">{studentEduLine(s)}</div>
                            </div>
                          </Link>
                        </td>
                        <td><MiniBar value={m.attendance.rate} width={70} /></td>
                        <td><MiniBar value={m.avg_score} width={70} /></td>
                        <td><MiniBar value={m.tests_avg} width={70} /></td>
                        <td className="font-mono text-sm" style={{ color: m.missing ? 'var(--red-600)' : 'var(--text-3)' }}>{m.missing} ta</td>
                        <td>{m.risk ? <Pill tone="red" >Xavf</Pill> : <Pill tone="green">Me'yorda</Pill>}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
                            <Link to={`/tutor/students/${s.id}`} className="icon-btn" title="Batafsil"><Icon name="eye" size={15} /></Link>
                            <Link to={`/messages?to=${s.id}`} className="icon-btn" title="Xabar"><Icon name="comment" size={15} /></Link>
                            {!isAdmin && <button className="icon-btn" title="Ajratish" onClick={() => { if (confirm(`${s.display_name} ni ro'yxatdan ajratasizmi?`)) detach.mutate(s.id) }}><Icon name="x" size={15} /></button>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
      </Panel>
      {attachOpen && <AttachModal onClose={() => setAttachOpen(false)} />}
    </DashLayout>
  )
}
