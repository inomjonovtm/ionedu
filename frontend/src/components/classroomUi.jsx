import { useEffect } from 'react'
import Icon from './Icon'

/* Classroom / Tyutor sahifalari uchun umumiy yordamchilar */

export const CLASS_COLORS = {
  green: '#1F8A5B', blue: '#2F6FD0', amber: '#C98A12',
  red: '#C8473B', violet: '#7A4FD1', teal: '#168C99',
}

export const EDU_LEVELS = [
  { value: 'school', label: 'Maktab', unit: 'Sinf', gradeLabel: 'Sinf (1–11)', max: 11 },
  { value: 'university', label: 'Universitet', unit: 'Guruh', gradeLabel: 'Kurs (1–6)', max: 6 },
]
export const eduLevel = (v) => EDU_LEVELS.find(l => l.value === v) || EDU_LEVELS[0]

export const ATTENDANCE = {
  present: { label: 'Keldi', tone: 'green' },
  late: { label: 'Kechikdi', tone: 'amber' },
  excused: { label: 'Sababli', tone: 'blue' },
  absent: { label: 'Kelmadi', tone: 'red' },
}

export const ASSIGNMENT_KINDS = {
  assignment: { label: 'Topshiriq', icon: 'fileText' },
  material: { label: 'Material', icon: 'book' },
  announcement: { label: "E'lon", icon: 'bell' },
}

export const NOTE_KINDS = {
  talk: { label: 'Individual suhbat', icon: 'comment', tone: 'blue' },
  problem: { label: 'Muammo', icon: 'alert', tone: 'red' },
  advice: { label: 'Maslahat', icon: 'sparkles', tone: 'green' },
  parent: { label: "Ota-ona bilan aloqa", icon: 'phone', tone: 'amber' },
}

export const APPEAL_STATUS = {
  new: { label: 'Yangi', tone: 'blue' },
  in_progress: { label: "Ko'rib chiqilmoqda", tone: 'amber' },
  resolved: { label: 'Hal qilindi', tone: 'green' },
}
export const APPEAL_CATEGORY = { problem: 'Muammo', suggestion: 'Taklif', question: 'Savol' }
export const APPEAL_TARGET = { tutor: 'Tyutor', teacher: "O'qituvchi", admin: "Ma'muriyat" }

export const ROLE_LABEL = {
  student: "O'quvchi", teacher: "O'qituvchi", tutor: 'Tyutor', admin: 'Administrator',
}

/** DashLayout uchun panel turi foydalanuvchi roliga qarab */
export const layoutKind = (role) => (['teacher', 'admin', 'tutor'].includes(role) ? role : 'student')

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('uz-UZ') : '—')
export const fmtDateTime = (d) => (d
  ? new Date(d).toLocaleString('uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—')
export const todayISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export const pct = (v) => (v === null || v === undefined ? '—' : `${Math.round(v)}%`)

/** O'quvchining ta'lim ma'lumoti bir qatorda: "Maktab · 9-sinf · 9-A" */
export function studentEduLine(s) {
  if (!s) return ''
  const uni = s.edu_level === 'university'
  return [
    uni ? 'Universitet' : 'Maktab',
    s.grade ? (uni ? `${s.grade}-kurs` : `${s.grade}-sinf`) : null,
    s.study_group || null,
    uni ? s.faculty : null,
    s.school || null,
  ].filter(Boolean).join(' · ')
}

export function errMsg(e, fallback = 'Xatolik yuz berdi') {
  const d = e?.response?.data
  if (!d) return fallback
  if (typeof d === 'string') return fallback
  if (d.detail) return d.detail
  const first = Object.values(d).flat()[0]
  return typeof first === 'string' ? first : fallback
}

/** Ball / foizga qarab rang */
export function scoreTone(v) {
  if (v === null || v === undefined) return 'gray'
  if (v >= 85) return 'green'
  if (v >= 60) return 'blue'
  if (v >= 40) return 'amber'
  return 'red'
}

export function Pill({ tone = 'gray', children }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function Avatar({ user, size = 32, tone = 'blue' }) {
  return (
    <div className={`avatar avatar-${tone}`} style={{ width: size, height: size, fontSize: Math.max(10, size / 3), flexShrink: 0 }}>
      {user?.initials || '?'}
    </div>
  )
}

export function Modal({ title, onClose, children, width = 520 }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div className="modal" style={{ maxWidth: width, maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <h3 style={{ fontSize: 18, margin: 0 }}>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish"><Icon name="x" size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Segmentli tab tugmalari */
export function SegTabs({ value, onChange, items }) {
  return (
    <div className="seg-tabs">
      {items.map(it => (
        <button key={it.value} type="button" className={value === it.value ? 'on' : ''} onClick={() => onChange(it.value)}>
          {it.label}{it.count !== undefined && <span className="n">{it.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Kichik progress chiziq + foiz */
export function MiniBar({ value, width = 90 }) {
  const v = value ?? 0
  const color = { green: 'var(--green-600)', blue: 'var(--blue-600)', amber: 'var(--amber-600)', red: 'var(--red-600)', gray: 'var(--text-4)' }[scoreTone(value)]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="progress" style={{ height: 4, width }}>
        <div className="progress-fill" style={{ width: `${Math.min(100, v)}%`, background: color }} />
      </div>
      <span className="text-xs font-mono" style={{ color: 'var(--text-3)', minWidth: 34 }}>{pct(value)}</span>
    </div>
  )
}

/** CSV yuklab olish (Excel'da ochiladi) */
export function downloadCsv(filename, header, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + [header, ...rows].map(r => r.map(esc).join(';')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
