import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import { PageHead, Panel, EmptyState, StatCard } from '../../components/Dash'
import { PERIOD_TABS } from './TutorAttendance'
import { Avatar, Pill, MiniBar, SegTabs, fmtDate, pct, scoreTone, studentEduLine } from '../../components/classroomUi'

export default function TutorPerformance() {
  const [period, setPeriod] = useState('quarter')
  const [only, setOnly] = useState('all')
  const { data } = useQuery({
    queryKey: ['tutor-performance', period],
    queryFn: () => api.get(`/tutor/performance/?period=${period}`).then(r => r.data),
  })
  const rows = data?.rows || []
  const avg = (vals) => { const v = vals.filter(x => x !== null && x !== undefined); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null }
  const low = rows.filter(r => (r.metrics.avg_score !== null && r.metrics.avg_score < 60) || (r.metrics.tests_avg !== null && r.metrics.tests_avg < 60))
  const list = (only === 'low' ? low : rows).slice().sort((a, b) => (a.metrics.avg_score ?? 101) - (b.metrics.avg_score ?? 101))

  return (
    <DashLayout kind="tutor">
      <PageHead title="O'zlashtirish" sub="Topshiriqlar baholari, test natijalari va kurslardagi jarayon">
        <SegTabs value={period} onChange={setPeriod} items={PERIOD_TABS} />
      </PageHead>
      <div className="kpi-grid">
        <StatCard icon="chart" value={pct(avg(rows.map(r => r.metrics.avg_score)))} label="Topshiriqlar o'rtachasi" tone="blue" delay={0} />
        <StatCard icon="fileText" value={pct(avg(rows.map(r => r.metrics.tests_avg)))} label="Testlar o'rtachasi" tone="amber" delay={1} />
        <StatCard icon="alert" value={low.length} label="Past o'zlashtiruvchilar" hint="60% dan past" tone={low.length ? 'red' : 'gray'} delay={2} />
        <StatCard icon="book" value={pct(avg(rows.map(r => r.metrics.course_progress)))} label="Kurslar jarayoni" tone="green" delay={3} />
      </div>

      <Panel title="O'quvchilar reytingi" count={list.length} style={{ marginBottom: 20 }}
        action={<SegTabs value={only} onChange={setOnly} items={[{ value: 'all', label: 'Barchasi' }, { value: 'low', label: "Past o'zlashtiruvchilar", count: low.length }]} />}>
        {list.length === 0 ? <EmptyState small icon="chart" title="Ma'lumot yo'q" /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead><tr><th>O'quvchi</th><th>Topshiriqlar</th><th>Testlar</th><th>Kurslar</th><th>Baholangan</th><th>Qarzdorlik</th></tr></thead>
              <tbody>{list.map(r => (
                <tr key={r.id}>
                  <td><Link to={`/tutor/students/${r.id}`} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <Avatar user={r} size={28} tone={r.metrics.risk ? 'rose' : 'blue'} />
                    <div><div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{r.display_name}</div><div className="text-xs text-muted">{studentEduLine(r)}</div></div>
                  </Link></td>
                  <td><MiniBar value={r.metrics.avg_score} width={70} /></td>
                  <td><MiniBar value={r.metrics.tests_avg} width={70} /></td>
                  <td><MiniBar value={r.metrics.course_progress} width={70} /></td>
                  <td className="font-mono text-sm">{r.metrics.graded}</td>
                  <td className="font-mono text-sm" style={{ color: r.metrics.missing ? 'var(--red-600)' : undefined }}>{r.metrics.missing}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="two-col">
        <Panel title="So'nggi baholar" count={data?.grades?.length}>
          {!data?.grades?.length ? <EmptyState small icon="checkC" title="Baholar yo'q" /> : data.grades.map(g => (
            <div key={g.id} className="row-line">
              <Avatar user={g.student} size={26} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{g.student.display_name}</div>
                <div className="text-xs text-muted">{g.title} · {g.classroom} · {fmtDate(g.graded_at)}</div>
              </div>
              <Pill tone={scoreTone(g.percent)}>{g.score}/{g.max_score}</Pill>
            </div>
          ))}
        </Panel>
        <Panel title="Test natijalari" count={data?.tests?.length}>
          {!data?.tests?.length ? <EmptyState small icon="fileText" title="Testlar yo'q" /> : data.tests.map(t => (
            <div key={t.id} className="row-line">
              <Avatar user={t.student} size={26} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{t.student.display_name}</div>
                <div className="text-xs text-muted">{t.title} · {fmtDate(t.finished_at)}</div>
              </div>
              <Pill tone={t.passed ? 'green' : 'red'}>{Math.round(t.score_percent)}%</Pill>
            </div>
          ))}
        </Panel>
      </div>
    </DashLayout>
  )
}
