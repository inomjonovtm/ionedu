import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { PageHead, EmptyState } from '../../components/Dash'
import { useAuth } from '../../store/auth'
import {
  CLASS_COLORS, EDU_LEVELS, eduLevel, layoutKind, errMsg, Modal, SegTabs,
} from '../../components/classroomUi'

const css = `
  .cls-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 16px; }
  .cls-card {
    background: var(--white); border: 1px solid var(--border-2); border-radius: 16px; overflow: hidden;
    text-decoration: none; color: inherit; display: flex; flex-direction: column;
    transition: box-shadow .15s ease, transform .15s ease;
  }
  .cls-card:hover { box-shadow: var(--shadow-soft); transform: translateY(-2px); }
  .cls-card .top { padding: 18px 18px 16px; color: #fff; position: relative; min-height: 96px; }
  .cls-card .top h3 { font-size: 18px; margin: 0 0 4px; color: #fff; letter-spacing: -0.02em; }
  .cls-card .top .sub { font-size: 13px; opacity: .9; }
  .cls-card .top .lvl {
    position: absolute; top: 14px; right: 14px; font-size: 10.5px; font-family: var(--font-mono);
    text-transform: uppercase; letter-spacing: .08em; background: rgba(255,255,255,.18);
    padding: 3px 8px; border-radius: 999px;
  }
  .cls-card .bot { padding: 12px 18px; display: flex; gap: 16px; font-size: 12.5px; color: var(--text-3); align-items: center; }
  .cls-card .bot span { display: inline-flex; align-items: center; gap: 5px; }
  .color-pick { display: flex; gap: 8px; }
  .color-pick button { width: 28px; height: 28px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; }
  .color-pick button.on { border-color: var(--text); box-shadow: inset 0 0 0 2px #fff; }
  .lvl-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 16px; }
  .lvl-pick button {
    text-align: left; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--border);
    background: var(--white); cursor: pointer;
  }
  .lvl-pick button.on { border-color: var(--green-600); background: var(--green-50); box-shadow: inset 0 0 0 1px var(--green-600); }
  .lvl-pick .nm { font-weight: 600; font-size: 14px; }
  .lvl-pick .ds { font-size: 12px; color: var(--text-3); margin-top: 2px; }
`

export function ClassForm({ initial, onSaved, onClose }) {
  const [f, setF] = useState(initial || {
    name: '', subject: '', description: '', edu_level: 'school', grade: '', institution: '', faculty: '', color: 'green',
  })
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const lvl = eduLevel(f.edu_level)
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, grade: f.grade === '' || f.grade === null ? null : Number(f.grade) }
      return initial?.id ? api.patch(`/classrooms/${initial.id}/`, body) : api.post('/classrooms/', body)
    },
    onSuccess: (r) => { toast.success('Saqlandi'); onSaved?.(r.data) },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <form onSubmit={e => { e.preventDefault(); save.mutate() }}>
      <div className="lvl-pick">
        {EDU_LEVELS.map(l => (
          <button type="button" key={l.value} className={f.edu_level === l.value ? 'on' : ''} onClick={() => set('edu_level', l.value)}>
            <div className="nm">{l.value === 'school' ? '🏫 Maktab — sinf' : '🎓 Universitet — guruh'}</div>
            <div className="ds">{l.value === 'school' ? "1–11 sinf o'quvchilari" : "Bakalavr / magistr talabalari"}</div>
          </button>
        ))}
      </div>
      <div className="field">
        <label className="label">{lvl.unit} nomi *</label>
        <input className="input" required value={f.name} onChange={e => set('name', e.target.value)}
          placeholder={f.edu_level === 'school' ? 'Masalan: 9-A sinf' : 'Masalan: 211-guruh'} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div className="field">
          <label className="label">Fan</label>
          <input className="input" value={f.subject} onChange={e => set('subject', e.target.value)} placeholder="Geografiya" />
        </div>
        <div className="field">
          <label className="label">{lvl.gradeLabel}</label>
          <input className="input" type="number" min={1} max={lvl.max} value={f.grade ?? ''} onChange={e => set('grade', e.target.value)} />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: f.edu_level === 'university' ? '1fr 1fr' : '1fr', gap: 12 }}>
        <div className="field">
          <label className="label">{f.edu_level === 'school' ? 'Maktab' : 'OTM (universitet)'}</label>
          <input className="input" value={f.institution} onChange={e => set('institution', e.target.value)}
            placeholder={f.edu_level === 'school' ? '1-IDUM' : "O'zMU"} />
        </div>
        {f.edu_level === 'university' && (
          <div className="field">
            <label className="label">Fakultet / yo'nalish</label>
            <input className="input" value={f.faculty} onChange={e => set('faculty', e.target.value)} placeholder="Geografiya fakulteti" />
          </div>
        )}
      </div>
      <div className="field">
        <label className="label">Tavsif</label>
        <textarea className="textarea" rows={2} value={f.description} onChange={e => set('description', e.target.value)} />
      </div>
      <div className="field">
        <label className="label">Rang</label>
        <div className="color-pick">
          {Object.entries(CLASS_COLORS).map(([k, c]) => (
            <button type="button" key={k} className={f.color === k ? 'on' : ''} style={{ background: c }} onClick={() => set('color', k)} aria-label={k} />
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 8 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Bekor qilish</button>
        <button className="btn btn-primary" disabled={save.isPending}>{save.isPending ? 'Saqlanmoqda…' : 'Saqlash'}</button>
      </div>
    </form>
  )
}

function JoinForm({ onClose }) {
  const [code, setCode] = useState('')
  const qc = useQueryClient()
  const navigate = useNavigate()
  const join = useMutation({
    mutationFn: () => api.post('/classrooms/join/', { code }),
    onSuccess: (r) => {
      toast.success(`«${r.data.name}» ga qo'shildingiz`)
      qc.invalidateQueries({ queryKey: ['classrooms'] })
      navigate(`/classes/${r.data.id}`)
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  return (
    <form onSubmit={e => { e.preventDefault(); join.mutate() }}>
      <p className="text-sm text-muted" style={{ marginTop: 0 }}>
        O'qituvchingiz bergan 6 belgili kodni kiriting.
      </p>
      <input className="input font-mono" autoFocus value={code} maxLength={8}
        onChange={e => setCode(e.target.value.toUpperCase())} placeholder="AB3XK9"
        style={{ fontSize: 22, letterSpacing: '0.25em', textAlign: 'center', height: 54 }} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Bekor qilish</button>
        <button className="btn btn-primary" disabled={code.length < 4 || join.isPending}>Qo'shilish</button>
      </div>
    </form>
  )
}

export default function ClassList() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [level, setLevel] = useState('all')
  const [archived, setArchived] = useState(false)
  const [modal, setModal] = useState(null)
  const canCreate = user.role === 'teacher' || user.role === 'admin'

  const { data: classes = [], isLoading } = useQuery({
    queryKey: ['classrooms', archived],
    queryFn: () => api.get(`/classrooms/${archived ? '?archived=1' : ''}`).then(r => r.data),
  })
  const list = classes.filter(c => level === 'all' || c.edu_level === level)
  const count = (l) => classes.filter(c => c.edu_level === l).length

  const title = user.role === 'student' ? 'Sinflarim' : user.role === 'admin' ? 'Sinf va guruhlar' : 'Sinf va guruhlarim'

  return (
    <DashLayout kind={layoutKind(user.role)}>
      <style>{css}</style>
      <PageHead title={title}
        sub={user.role === 'student'
          ? "O'qituvchingiz sinfi yoki guruhiga kod orqali qo'shiling, vazifalarni shu yerda bajaring"
          : "Maktab sinflari va universitet guruhlarini yarating, topshiriq bering, davomat va baholarni yuriting"}>
        {user.role === 'student' && (
          <button className="btn btn-primary" onClick={() => setModal('join')}><Icon name="plus" size={15} /> Kod bilan qo'shilish</button>
        )}
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setModal('create')}><Icon name="plus" size={15} /> Yangi sinf / guruh</button>
        )}
      </PageHead>

      <div className="table-toolbar">
        <SegTabs value={level} onChange={setLevel} items={[
          { value: 'all', label: 'Barchasi', count: classes.length },
          { value: 'school', label: '🏫 Maktab', count: count('school') },
          { value: 'university', label: '🎓 Universitet', count: count('university') },
        ]} />
        {canCreate && (
          <label className="checkbox text-sm">
            <input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} /> Arxivdagilar
          </label>
        )}
      </div>

      {isLoading ? (
        <div className="text-muted" style={{ padding: 40, textAlign: 'center' }}>Yuklanmoqda…</div>
      ) : list.length === 0 ? (
        <div className="panel"><EmptyState icon="grad"
          title={user.role === 'student' ? "Hali hech qaysi sinfga qo'shilmagansiz" : "Hozircha sinf yoki guruh yo'q"}
          sub={user.role === 'student' ? "O'qituvchingizdan sinf kodini so'rang." : "Birinchi sinf yoki guruhingizni yarating — o'quvchilar kod orqali qo'shiladi."}
          action={user.role === 'student'
            ? <button className="btn btn-primary btn-sm" onClick={() => setModal('join')}>Kod bilan qo'shilish</button>
            : canCreate && <button className="btn btn-primary btn-sm" onClick={() => setModal('create')}>Yaratish</button>} /></div>
      ) : (
        <div className="cls-grid">
          {list.map(c => (
            <Link key={c.id} to={`/classes/${c.id}`} className="cls-card fade-up">
              <div className="top" style={{ background: CLASS_COLORS[c.color] || CLASS_COLORS.green }}>
                <span className="lvl">{c.edu_level === 'university' ? 'Guruh' : 'Sinf'}</span>
                <h3>{c.name}</h3>
                <div className="sub">{[c.subject, c.institution].filter(Boolean).join(' · ') || '—'}</div>
                {user.role !== 'teacher' && <div className="sub" style={{ marginTop: 6 }}>{c.teacher?.display_name}</div>}
              </div>
              <div className="bot">
                <span><Icon name="users" size={13} /> {c.students_count}</span>
                <span><Icon name="fileText" size={13} /> {c.assignments_count}</span>
                {c.code && <span className="font-mono" style={{ marginLeft: 'auto' }}>{c.code}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {modal === 'create' && (
        <Modal title="Yangi sinf / guruh" onClose={() => setModal(null)} width={560}>
          <ClassForm onClose={() => setModal(null)} onSaved={(c) => {
            setModal(null); qc.invalidateQueries({ queryKey: ['classrooms'] }); navigate(`/classes/${c.id}`)
          }} />
        </Modal>
      )}
      {modal === 'join' && (
        <Modal title="Sinf / guruhga qo'shilish" onClose={() => setModal(null)} width={420}>
          <JoinForm onClose={() => setModal(null)} />
        </Modal>
      )}
    </DashLayout>
  )
}
