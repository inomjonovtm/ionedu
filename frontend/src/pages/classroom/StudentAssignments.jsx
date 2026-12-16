import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { PageHead, Panel, EmptyState, StatCard } from '../../components/Dash'
import { CLASS_COLORS, fmtDateTime, Pill, SegTabs, scoreTone } from '../../components/classroomUi'

function bucket(a) {
  const s = a.my_submission
  if (s?.status === 'graded') return 'graded'
  if (s) return 'submitted'
  if (a.due_at && new Date(a.due_at) < new Date()) return 'missing'
  return 'todo'
}

export default function StudentAssignments() {
  const [tab, setTab] = useState('todo')
  const { data: items = [], isLoading } = useQuery({
    queryKey: ['my-assignments'],
    queryFn: () => api.get('/assignments/?kind=assignment').then(r => r.data),
  })
  const by = { todo: [], submitted: [], graded: [], missing: [] }
  items.forEach(a => by[bucket(a)].push(a))
  const dueKey = a => (a.due_at ? Date.parse(a.due_at) : Number.MAX_SAFE_INTEGER)
  by.todo.sort((x, y) => dueKey(x) - dueKey(y))
  const graded = by.graded.map(a => a.my_submission.percent).filter(v => v !== null)
  const avg = graded.length ? Math.round(graded.reduce((s, v) => s + v, 0) / graded.length) : null
  const list = by[tab]

  return (
    <DashLayout kind="student">
      <PageHead title="Vazifalarim" sub="Barcha sinf va guruhlaringizdagi topshiriqlar bir joyda" />
      <div className="kpi-grid">
        <StatCard icon="clock" value={by.todo.length} label="Bajarilishi kerak" tone="blue" delay={0} />
        <StatCard icon="send" value={by.submitted.length} label="Tekshirilmoqda" tone="amber" delay={1} />
        <StatCard icon="checkC" value={by.graded.length} label="Baholangan" hint={avg !== null ? `O'rtacha: ${avg}%` : undefined} tone="green" delay={2} />
        <StatCard icon="alert" value={by.missing.length} label="Muddati o'tgan" tone={by.missing.length ? 'red' : 'gray'} delay={3} />
      </div>
      <div className="table-toolbar">
        <SegTabs value={tab} onChange={setTab} items={[
          { value: 'todo', label: 'Bajarilishi kerak', count: by.todo.length },
          { value: 'missing', label: "Muddati o'tgan", count: by.missing.length },
          { value: 'submitted', label: 'Topshirilgan', count: by.submitted.length },
          { value: 'graded', label: 'Baholangan', count: by.graded.length },
        ]} />
      </div>
      <Panel title="Topshiriqlar" count={list.length}>
        {isLoading ? <div className="text-muted" style={{ padding: 30 }}>Yuklanmoqda…</div>
          : list.length === 0 ? (
            <EmptyState icon="checkC" title={tab === 'todo' ? 'Barcha vazifalar bajarilgan 🎉' : "Bu bo'limda hech narsa yo'q"}
              sub={items.length === 0 ? "Sinfga qo'shiling — o'qituvchi bergan topshiriqlar shu yerda chiqadi." : ''}
              action={items.length === 0 && <Link to="/classes" className="btn btn-primary btn-sm">Sinflarim</Link>} />
          ) : list.map(a => (
            <Link key={a.id} to={`/classes/${a.classroom}/a/${a.id}`} className="row-line">
              <span style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, background: CLASS_COLORS[a.classroom_color] || CLASS_COLORS.green }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text)' }}>{a.title}</div>
                <div className="text-xs text-muted">{a.classroom_name} · {a.due_at ? `Muddat: ${fmtDateTime(a.due_at)}` : 'Muddatsiz'}</div>
              </div>
              {tab === 'graded'
                ? <Pill tone={scoreTone(a.my_submission.percent)}>{a.my_submission.score}/{a.max_score}</Pill>
                : <Icon name="chevR" size={16} />}
            </Link>
          ))}
      </Panel>
    </DashLayout>
  )
}
