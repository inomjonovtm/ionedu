import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import { PageHead, Panel, EmptyState, StatCard } from '../../components/Dash'
import { ATTENDANCE, Avatar, Pill, MiniBar, SegTabs, fmtDate, pct, studentEduLine } from '../../components/classroomUi'

export const PERIOD_TABS = [
  { value: 'week', label: 'Hafta' },
  { value: 'month', label: 'Oy' },
  { value: 'quarter', label: 'Chorak' },
  { value: 'year', label: 'Yil' },
]

export default function TutorAttendance() {
  const [period, setPeriod] = useState('month')
  const { data } = useQuery({
    queryKey: ['tutor-attendance', period],
    queryFn: () => api.get(`/tutor/attendance/?period=${period}`).then(r => r.data),
  })
  const rows = data?.rows || []
  const tot = rows.reduce((a, r) => {
    const x = r.metrics.attendance
    a.total += x.total; a.absent += x.absent; a.late += x.late; a.excused += x.excused
    return a
  }, { total: 0, absent: 0, late: 0, excused: 0 })
  const sorted = [...rows].sort((a, b) => (a.metrics.attendance.rate ?? 101) - (b.metrics.attendance.rate ?? 101))

  return (
    <DashLayout kind="tutor">
      <PageHead title="Davomat" sub="O'quvchilaringiz kelgan-kelmaganligi — o'qituvchilar sinf/guruhda belgilagan ma'lumotlar asosida">
        <SegTabs value={period} onChange={setPeriod} items={PERIOD_TABS} />
      </PageHead>
      <div className="kpi-grid">
        <StatCard icon="calendar" value={tot.total} label="Belgilangan darslar" tone="blue" delay={0} />
        <StatCard icon="x" value={tot.absent} label="Kelmagan" tone="red" delay={1} />
        <StatCard icon="clock" value={tot.late} label="Kechikkan" tone="amber" delay={2} />
        <StatCard icon="checkC" value={pct(tot.total ? (tot.total - tot.absent) / tot.total * 100 : null)} label="Umumiy davomat" tone="green" delay={3} />
      </div>
      <div className="two-col" style={{ gridTemplateColumns: '3fr 2fr', alignItems: 'start' }}>
        <Panel title="O'quvchilar kesimida" count={rows.length}>
          {rows.length === 0 ? <EmptyState small icon="users" title="O'quvchilar yo'q" /> : (
            <table className="table">
              <thead><tr><th>O'quvchi</th><th>Davomat</th><th title="Kelmadi / Kechikdi / Sababli">Y / Ke / S</th></tr></thead>
              <tbody>{sorted.map(r => {
                const a = r.metrics.attendance
                return (
                  <tr key={r.id}>
                    <td><Link to={`/tutor/students/${r.id}`} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                      <Avatar user={r} size={28} tone={a.rate !== null && a.rate < 75 ? 'rose' : 'blue'} />
                      <div><div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{r.display_name}</div><div className="text-xs text-muted">{studentEduLine(r)}</div></div>
                    </Link></td>
                    <td><MiniBar value={a.rate} /></td>
                    <td className="font-mono text-sm">
                      <span style={{ color: 'var(--red-600)' }}>{a.absent}</span> / <span style={{ color: 'var(--amber-600)' }}>{a.late}</span> / <span style={{ color: 'var(--blue-600)' }}>{a.excused}</span>
                    </td>
                  </tr>
                )
              })}</tbody>
            </table>
          )}
        </Panel>
        <Panel title="Dars qoldirish holatlari" count={data?.records?.length}>
          {!data?.records?.length ? <EmptyState small icon="checkC" title="Qoldirishlar yo'q" /> : data.records.map(a => (
            <Link key={a.id} to={`/tutor/students/${a.student.id}`} className="row-line">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{a.student.display_name}</div>
                <div className="text-xs text-muted">{fmtDate(a.date)} · {a.classroom_name}{a.note ? ` · ${a.note}` : ''}</div>
              </div>
              <Pill tone={ATTENDANCE[a.status].tone}>{ATTENDANCE[a.status].label}</Pill>
            </Link>
          ))}
        </Panel>
      </div>
    </DashLayout>
  )
}
