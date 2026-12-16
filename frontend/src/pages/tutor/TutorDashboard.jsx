import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import api from '../../api/client'
import DashLayout from '../../components/DashLayout'
import Icon from '../../components/Icon'
import { PageHead, StatCard, Panel, EmptyState } from '../../components/Dash'
import { useAuth } from '../../store/auth'
import { ATTENDANCE, NOTE_KINDS, Avatar, Pill, fmtDate, pct, studentEduLine } from '../../components/classroomUi'

export default function TutorDashboard() {
  const { user } = useAuth()
  const { data: d } = useQuery({
    queryKey: ['tutor-overview'],
    queryFn: () => api.get('/tutor/overview/').then(r => r.data),
  })

  return (
    <DashLayout kind="tutor">
      <PageHead title={`Salom, ${user?.full_name?.split(' ')[0] || 'Tyutor'}`}
        sub="Biriktirilgan o'quvchilaringizning ta'limiy rivojlanishi va muammolari — bir qarashda">
        <Link to="/tutor/notes?new=1" className="btn btn-secondary"><Icon name="pen" size={15} /> Qayd yozish</Link>
        <Link to="/tutor/students" className="btn btn-primary"><Icon name="userPlus" size={15} /> O'quvchi biriktirish</Link>
      </PageHead>

      <div className="kpi-grid">
        <StatCard icon="users" value={d?.students_total ?? '—'} label="Mening o'quvchilarim"
          hint={d ? `🏫 ${d.school_count} maktab · 🎓 ${d.university_count} universitet` : ''} tone="blue" to="/tutor/students" delay={0} />
        <StatCard icon="alert" value={d?.at_risk_count ?? '—'} label="E'tibor talab qiladi" hint="Past o'zlashtirish / dars qoldirish"
          tone={d?.at_risk_count ? 'red' : 'gray'} to="/tutor/students?risk=1" delay={1} />
        <StatCard icon="calendar" value={pct(d?.avg_attendance)} label="O'rtacha davomat" hint={d ? `${d.absences_week} ta qoldirish (7 kun)` : ''} tone="green" to="/tutor/attendance" delay={2} />
        <StatCard icon="chart" value={pct(d?.avg_score)} label="O'rtacha o'zlashtirish" hint={d ? `${d.open_notes} ochiq qayd · ${d.new_appeals} yangi murojaat` : ''} tone="amber" to="/tutor/performance" delay={3} />
      </div>

      <Panel title="E'tibor talab qiladigan o'quvchilar" count={d?.at_risk?.length} to="/tutor/students?risk=1" style={{ marginBottom: 20 }}>
        {!d?.at_risk?.length ? (
          <EmptyState small icon="checkC" title="Xavf ostidagi o'quvchi yo'q"
            sub={d?.students_total ? "Barcha o'quvchilar ko'rsatkichlari me'yorda." : "Avval o'quvchilarni biriktiring."} />
        ) : d.at_risk.map(s => (
          <Link key={s.id} to={`/tutor/students/${s.id}`} className="row-line">
            <Avatar user={s} tone="rose" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text)' }}>{s.display_name}</div>
              <div className="text-xs text-muted">{studentEduLine(s)}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              {s.metrics.risk_reasons.map(r => <Pill key={r} tone="red">{r}</Pill>)}
            </div>
          </Link>
        ))}
      </Panel>

      <div className="two-col">
        <Panel title="So'nggi dars qoldirishlar" to="/tutor/attendance">
          {!d?.recent_absences?.length ? (
            <EmptyState small icon="calendar" title="Oxirgi 7 kunda qoldirish yo'q" />
          ) : d.recent_absences.map(a => (
            <Link key={a.id} to={`/tutor/students/${a.student.id}`} className="row-line">
              <Avatar user={a.student} size={28} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>{a.student.display_name}</div>
                <div className="text-xs text-muted">{a.classroom_name} · {fmtDate(a.date)}{a.note ? ` · ${a.note}` : ''}</div>
              </div>
              <Pill tone={ATTENDANCE[a.status].tone}>{ATTENDANCE[a.status].label}</Pill>
            </Link>
          ))}
        </Panel>

        <Panel title="Rejalashtirilgan uchrashuvlar" to="/tutor/notes">
          {!d?.follow_ups?.length ? (
            <EmptyState small icon="clock" title="Rejalashtirilgan ish yo'q" sub="Qaydga «keyingi uchrashuv» sanasini qo'ysangiz shu yerda chiqadi." />
          ) : d.follow_ups.map(n => {
            const k = NOTE_KINDS[n.kind]
            const overdue = new Date(n.follow_up) < new Date(new Date().toDateString())
            return (
              <Link key={n.id} to={`/tutor/students/${n.student}`} className="row-line">
                <span className={`sc-ico tone-${k.tone}`} style={{ width: 30, height: 30, borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={k.icon} size={14} /></span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)' }}>{n.title}</div>
                  <div className="text-xs text-muted">{n.student_info?.display_name} · {k.label}</div>
                </div>
                <Pill tone={overdue ? 'red' : 'blue'}>{fmtDate(n.follow_up)}</Pill>
              </Link>
            )
          })}
        </Panel>
      </div>
    </DashLayout>
  )
}
