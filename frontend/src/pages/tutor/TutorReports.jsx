import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { PageHead, Panel, EmptyState, StatCard } from '../../components/Dash'
import { useAuth } from '../../store/auth'
import { NOTE_KINDS, Pill, MiniBar, SegTabs, fmtDate, pct, studentEduLine, downloadCsv } from '../../components/classroomUi'

const PERIODS = [
  { value: 'week', label: 'Haftalik' },
  { value: 'month', label: 'Oylik' },
  { value: 'quarter', label: 'Choraklik' },
  { value: 'year', label: 'Yillik' },
]

const printCss = `
  @media print {
    .dash-sb, .no-print { display: none !important; }
    .dash-shell { display: block !important; }
    .dash-main { padding: 0 !important; background: #fff !important; }
    .panel, .stat-card { break-inside: avoid; box-shadow: none !important; }
  }
`

export default function TutorReports() {
  const { user } = useAuth()
  const [period, setPeriod] = useState('month')
  const { data } = useQuery({
    queryKey: ['tutor-reports', period],
    queryFn: () => api.get(`/tutor/reports/?period=${period}`).then(r => r.data),
  })
  const s = data?.summary
  const rows = data?.rows || []
  const label = PERIODS.find(p => p.value === period)?.label

  const exportCsv = () => downloadCsv(`tyutor-hisobot-${period}.csv`,
    ["O'quvchi", "Ta'lim turi", 'Sinf/kurs', 'Guruh', 'Muassasa', 'Davomat %', 'Qoldirgan', "O'zlashtirish %", 'Testlar %', 'Bajarilmagan', 'Qaydlar', 'Xavf'],
    rows.map(r => [r.display_name, r.edu_level === 'university' ? 'Universitet' : 'Maktab', r.grade ?? '', r.study_group, r.school,
      r.metrics.attendance.rate ?? '', r.metrics.attendance.absent, r.metrics.avg_score ?? '', r.metrics.tests_avg ?? '',
      r.metrics.missing, r.metrics.notes, r.metrics.risk_reasons.join(', ')]))

  return (
    <DashLayout kind="tutor">
      <style>{printCss}</style>
      <PageHead title={`${label} hisobot`}
        sub={data ? `${fmtDate(data.since)} — ${fmtDate(data.until)} · Tyutor: ${user?.display_name}` : 'Yuklanmoqda…'}>
        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <SegTabs value={period} onChange={setPeriod} items={PERIODS} />
          <button className="btn btn-secondary btn-sm" onClick={exportCsv} disabled={!rows.length}><Icon name="download" size={13} /> Excel</button>
          <button className="btn btn-secondary btn-sm" onClick={() => window.print()}><Icon name="printer" size={13} /> Chop etish / PDF</button>
        </div>
      </PageHead>

      <div className="kpi-grid">
        <StatCard icon="users" value={s?.students ?? '—'} label="O'quvchilar" hint={s ? `${s.at_risk} tasi xavf ostida` : ''} tone="blue" delay={0} />
        <StatCard icon="calendar" value={pct(s?.avg_attendance)} label="O'rtacha davomat" hint={s ? `${s.absences} qoldirish / ${s.lessons_marked} dars` : ''} tone="green" delay={1} />
        <StatCard icon="chart" value={pct(s?.avg_score)} label="O'rtacha o'zlashtirish" hint={s ? `Testlar: ${pct(s.tests_avg)} · ${s.missing} qarzdorlik` : ''} tone="amber" delay={2} />
        <StatCard icon="pen" value={s?.notes ?? '—'} label="Individual ishlar" hint={s ? `${s.notes_resolved} tasi hal qilingan` : ''} tone="gray" delay={3} />
      </div>

      <div className="two-col" style={{ marginBottom: 20 }}>
        <Panel title="Maktab va universitet kesimida" flush={false}>
          {data && ['school', 'university'].map(l => {
            const g = data.by_level[l]
            return (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 0', borderBottom: '1px solid var(--border-2)' }}>
                <div style={{ width: 130, fontWeight: 600 }}>{l === 'school' ? '🏫 Maktab' : '🎓 Universitet'}</div>
                <div className="text-sm" style={{ width: 90 }}>{g.students} nafar</div>
                <div style={{ flex: 1 }}>
                  <div className="text-xs text-muted">Davomat</div><MiniBar value={g.avg_attendance} width={80} />
                </div>
                <div style={{ flex: 1 }}>
                  <div className="text-xs text-muted">O'zlashtirish</div><MiniBar value={g.avg_score} width={80} />
                </div>
                {g.at_risk > 0 && <Pill tone="red">{g.at_risk} xavf</Pill>}
              </div>
            )
          })}
        </Panel>
        <Panel title="Individual ishlash turlari" flush={false}>
          {s && Object.entries(NOTE_KINDS).map(([k, v]) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border-2)' }}>
              <span className="text-sm"><Icon name={v.icon} size={13} /> {v.label}</span>
              <span className="font-mono">{s.notes_by_kind[k] || 0}</span>
            </div>
          ))}
        </Panel>
      </div>

      <Panel title="O'quvchilar bo'yicha batafsil" count={rows.length}>
        {rows.length === 0 ? <EmptyState small icon="news" title="Hisobot uchun ma'lumot yo'q" /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>O'quvchi</th><th>Davomat</th><th>O'zlashtirish</th><th>Testlar</th><th>Qarzdorlik</th><th>Qaydlar</th><th>Xulosa</th></tr></thead>
              <tbody>{rows.map(r => (
                <tr key={r.id}>
                  <td><div style={{ fontWeight: 600, fontSize: 13.5 }}>{r.display_name}</div><div className="text-xs text-muted">{studentEduLine(r)}</div></td>
                  <td><MiniBar value={r.metrics.attendance.rate} width={60} /></td>
                  <td><MiniBar value={r.metrics.avg_score} width={60} /></td>
                  <td><MiniBar value={r.metrics.tests_avg} width={60} /></td>
                  <td className="font-mono text-sm">{r.metrics.missing}</td>
                  <td className="font-mono text-sm">{r.metrics.notes}</td>
                  <td className="text-xs">{r.metrics.risk ? <span style={{ color: 'var(--red-600)' }}>{r.metrics.risk_reasons.join('; ')}</span> : <span style={{ color: 'var(--green-700)' }}>Me'yorda</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>
    </DashLayout>
  )
}
