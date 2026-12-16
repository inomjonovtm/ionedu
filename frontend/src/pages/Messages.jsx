import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import api from '../api/client'
import DashLayout from '../components/DashLayout'
import Icon from '../components/Icon'
import { PageHead, EmptyState } from '../components/Dash'
import { useAuth } from '../store/auth'
import { layoutKind, errMsg, fmtDateTime, Avatar, ROLE_LABEL } from '../components/classroomUi'

const css = `
  .chat { display: grid; grid-template-columns: 300px 1fr; height: calc(100vh - 170px); min-height: 460px;
    background: var(--white); border: 1px solid var(--border-2); border-radius: 18px; overflow: hidden; }
  .chat-side { border-right: 1px solid var(--border-2); display: flex; flex-direction: column; min-height: 0; }
  .chat-side .search { padding: 12px; border-bottom: 1px solid var(--border-2); }
  .chat-list { overflow-y: auto; flex: 1; }
  .chat-item { display: flex; gap: 10px; padding: 11px 14px; cursor: pointer; align-items: center; border: none; background: none; width: 100%; text-align: left; }
  .chat-item:hover { background: var(--paper); }
  .chat-item.on { background: var(--green-50); }
  .chat-item .nm { font-weight: 600; font-size: 13.5px; }
  .chat-item .pv { font-size: 12px; color: var(--text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chat-item .cnt { background: var(--green-600); color: #fff; border-radius: 999px; font-size: 10.5px; min-width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; padding: 0 5px; }
  .chat-sec { font-family: var(--font-mono); font-size: 9.5px; text-transform: uppercase; letter-spacing: .1em; color: var(--text-4); padding: 10px 14px 4px; }
  .chat-main { display: flex; flex-direction: column; min-height: 0; }
  .chat-head { padding: 12px 18px; border-bottom: 1px solid var(--border-2); display: flex; gap: 10px; align-items: center; }
  .chat-body { flex: 1; overflow-y: auto; padding: 18px; display: flex; flex-direction: column; gap: 8px; background: var(--bg-soft); }
  .bubble { max-width: 70%; padding: 9px 13px; border-radius: 14px; font-size: 14px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; }
  .bubble.me { align-self: flex-end; background: var(--green-600); color: #fff; border-bottom-right-radius: 4px; }
  .bubble.them { align-self: flex-start; background: var(--white); border: 1px solid var(--border-2); border-bottom-left-radius: 4px; }
  .bubble .t { font-size: 10.5px; opacity: .7; margin-top: 3px; text-align: right; }
  .chat-input { display: flex; gap: 8px; padding: 12px; border-top: 1px solid var(--border-2); }
  @media (max-width: 820px) { .chat { grid-template-columns: 1fr; height: auto; } .chat-side { max-height: 260px; border-right: none; border-bottom: 1px solid var(--border-2); } .chat-main { height: 520px; } }
`

function Conversation({ userId }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const bodyRef = useRef(null)
  const { data, isError } = useQuery({
    queryKey: ['conversation', userId],
    queryFn: () => api.get(`/messages/with/${userId}/`).then(r => r.data),
    refetchInterval: 10000,
  })
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight
    qc.invalidateQueries({ queryKey: ['message-threads'] })
    qc.invalidateQueries({ queryKey: ['unread-counts'] })
  }, [data?.messages?.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const send = useMutation({
    mutationFn: () => api.post(`/messages/with/${userId}/`, { text }),
    onSuccess: () => { setText(''); qc.invalidateQueries({ queryKey: ['conversation', userId] }); qc.invalidateQueries({ queryKey: ['message-threads'] }) },
    onError: (e) => toast.error(errMsg(e)),
  })
  if (isError) return <div className="text-muted" style={{ padding: 30 }}>Suhbat topilmadi yoki bu foydalanuvchiga yozish mumkin emas.</div>
  if (!data) return <div className="text-muted" style={{ padding: 30 }}>Yuklanmoqda…</div>
  return (
    <>
      <div className="chat-head">
        <Avatar user={data.user} size={34} />
        <div>
          <div style={{ fontWeight: 600 }}>{data.user.display_name}</div>
          <div className="text-xs text-muted">{ROLE_LABEL[data.user.role]}</div>
        </div>
      </div>
      <div className="chat-body" ref={bodyRef}>
        {data.messages.length === 0 && <div className="text-sm text-muted" style={{ margin: 'auto' }}>Suhbatni boshlang 👋</div>}
        {data.messages.map(m => (
          <div key={m.id} className={`bubble ${m.sender === user.id ? 'me' : 'them'}`}>
            {m.text}
            <div className="t">{fmtDateTime(m.created_at)}{m.sender === user.id && (m.is_read ? ' ✓✓' : ' ✓')}</div>
          </div>
        ))}
      </div>
      {data.can_write ? (
        <form className="chat-input" onSubmit={e => { e.preventDefault(); if (text.trim()) send.mutate() }}>
          <textarea className="textarea" rows={1} style={{ resize: 'none', minHeight: 42 }} value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) send.mutate() } }}
            placeholder="Xabar yozing… (Enter — yuborish)" />
          <button className="btn btn-primary" disabled={!text.trim() || send.isPending}><Icon name="send" size={15} /></button>
        </form>
      ) : <div className="chat-input text-sm text-muted">Bu foydalanuvchiga yozish imkoni yo'q.</div>}
    </>
  )
}

export default function Messages() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const active = params.get('to')
  const [q, setQ] = useState('')
  const { data: threads = [] } = useQuery({
    queryKey: ['message-threads'],
    queryFn: () => api.get('/messages/threads/').then(r => r.data),
    refetchInterval: 20000,
  })
  const { data: contacts = [] } = useQuery({
    queryKey: ['message-contacts', q],
    queryFn: () => api.get(`/messages/contacts/${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(r => r.data),
  })
  const threadIds = new Set(threads.map(t => t.user.id))
  const ql = q.trim().toLowerCase()
  const shownThreads = threads.filter(t => !ql || t.user.display_name.toLowerCase().includes(ql))
  const others = contacts.filter(c => !threadIds.has(c.id))
  const open = (id) => setParams({ to: String(id) })

  return (
    <DashLayout kind={layoutKind(user.role)}>
      <style>{css}</style>
      <PageHead title="Xabarlar" sub={user.role === 'student'
        ? "O'qituvchilaringiz va tyutoringiz bilan yozishma"
        : user.role === 'tutor' ? "O'quvchilar, o'qituvchilar va ma'muriyat bilan yozishma" : "O'quvchilar, tyutorlar va hamkasblar bilan yozishma"} />
      <div className="chat">
        <div className="chat-side">
          <div className="search">
            <input className="input" style={{ height: 36 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Qidirish…" />
          </div>
          <div className="chat-list">
            {shownThreads.length > 0 && <div className="chat-sec">Suhbatlar</div>}
            {shownThreads.map(t => (
              <button key={t.user.id} type="button" className={`chat-item ${String(t.user.id) === active ? 'on' : ''}`} onClick={() => open(t.user.id)}>
                <Avatar user={t.user} size={34} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="nm">{t.user.display_name}</div>
                  <div className="pv">{t.last.sender === user.id ? 'Siz: ' : ''}{t.last.text}</div>
                </div>
                {t.unread > 0 && <span className="cnt">{t.unread}</span>}
              </button>
            ))}
            {others.length > 0 && <div className="chat-sec">Kontaktlar</div>}
            {others.map(c => (
              <button key={c.id} type="button" className={`chat-item ${String(c.id) === active ? 'on' : ''}`} onClick={() => open(c.id)}>
                <Avatar user={c} size={34} tone="teal" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="nm">{c.display_name}</div>
                  <div className="pv">{ROLE_LABEL[c.role]}</div>
                </div>
              </button>
            ))}
            {shownThreads.length === 0 && others.length === 0 && (
              <div className="text-sm text-muted" style={{ padding: 20 }}>
                {user.role === 'student' ? "Sinfga qo'shilganingizdan keyin o'qituvchilaringiz shu yerda chiqadi." : 'Kontaktlar topilmadi.'}
              </div>
            )}
          </div>
        </div>
        <div className="chat-main">
          {active ? <Conversation key={active} userId={active} /> : (
            <div style={{ margin: 'auto' }}><EmptyState icon="comment" title="Suhbatni tanlang" sub="Chap tomondan kontaktni tanlang yoki qidiring." /></div>
          )}
        </div>
      </div>
    </DashLayout>
  )
}
