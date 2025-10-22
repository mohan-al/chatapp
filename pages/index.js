import { useEffect, useRef, useState } from 'react'
import io from 'socket.io-client'

let socket

export default function Home() {
  const [connected, setConnected] = useState(false)
  const [nickname, setNickname] = useState('')
  const [joined, setJoined] = useState(false)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(null)

  const messagesRef = useRef(null)

  useEffect(() => {
    socket = io()

    // register handlers first so we don't miss history when auto-joining
    socket.on('history', (items) => {
      setMessages((m) => [...items, ...m])
      scrollToBottom()
    })
    socket.on('message', (msg) => {
      setMessages((m) => [...m, msg])
      scrollToBottom()
    })
    socket.on('system', (s) => {
      setMessages((m) => [...m, { id: 'sys-' + Date.now(), system: true, ...s }])
      scrollToBottom()
    })
    socket.on('typing', ({ nickname, isTyping }) => {
      setTyping(isTyping ? nickname : null)
    })

    socket.on('connect', () => {
      setConnected(true)
      // Auto-join if cookie exists (emit after handlers are set)
      const saved = getCookie('chat_nickname')
      if (saved) {
        setNickname(saved === 'Anonymous' ? '' : saved)
        socket.emit('join', { nickname: saved === 'Anonymous' ? '' : saved })
        setJoined(true)
      }
    })

    socket.on('disconnect', () => setConnected(false))

    return () => {
      socket?.disconnect()
    }
  }, [])

  function scrollToBottom() {
    setTimeout(() => {
      messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight, behavior: 'smooth' })
    }, 50)
  }

  const doJoin = () => {
    const name = nickname.trim() || 'Anonymous'
    // save in cookie for persistence across refresh
    setCookie('chat_nickname', name, 365)
    socket.emit('join', { nickname: nickname.trim() })
    setJoined(true)
    if (!nickname.trim()) setNickname('')
  }

  const send = () => {
    if (!text.trim()) return
    socket.emit('message', { text: text.trim() })
    setText('')
  }

  let typingTimeout
  const handleTyping = (v) => {
    setText(v)
    socket.emit('typing', { isTyping: !!v })
    clearTimeout(typingTimeout)
    typingTimeout = setTimeout(() => socket.emit('typing', { isTyping: false }), 800)
  }

  // cookie helpers
  function setCookie(name, value, days = 365) {
    const expires = new Date(Date.now() + days * 864e5).toUTCString()
    document.cookie = name + '=' + encodeURIComponent(value) + '; expires=' + expires + '; path=/'
  }
  function getCookie(name) {
    const match = document.cookie.match('(?:^|; )' + name + '=([^;]*)')
    return match ? decodeURIComponent(match[1]) : ''
  }
  function deleteCookie(name) {
    document.cookie = name + '=; max-age=0; path=/'
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Simple Chat</h1>
        <div className="status">{connected ? 'Connected' : 'Disconnected'}</div>
      </header>

      {!joined && (
        <div className="joinModal">
          <div className="joinCard">
            <h2>Enter username (optional)</h2>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Type a username or leave empty" />
            <div className="joinActions">
              <button onClick={doJoin} className="primary">Join</button>
              <button onClick={() => { setNickname(''); doJoin() }} className="muted">Continue as Anonymous</button>
            </div>
          </div>
        </div>
      )}

      <main className="main">
        <aside className="sidebar">
          <div className="profile">
            <div className="avatar">{(nickname || 'You').charAt(0)?.toUpperCase()}</div>
            <div className="name">{nickname || 'Anonymous'}</div>
          </div>
          <div className="help">Open another browser/profile and visit this URL to chat.</div>
        </aside>

        <section className="chat">
          <div className="messages" ref={messagesRef}>
            {messages.map((m) => (
              m.system ? (
                <div key={m.id} className="system">{m.nickname} {m.event === 'join' ? 'joined' : 'left'} • {new Date(m.time).toLocaleTimeString()}</div>
              ) : (
                <div key={m.id} className={"message " + ((m.nickname === (nickname || 'Anonymous')) ? 'me' : 'them')}>
                  <div className="meta">{m.nickname} • <span className="time">{new Date(m.time).toLocaleTimeString()}</span></div>
                  <div className="bubble">{typeof m.text === 'string' ? m.text : JSON.stringify(m.text)}</div>
                </div>
              )
            ))}
          </div>

          <div className="composer">
            <textarea value={text} onChange={(e) => handleTyping(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} placeholder="Type a message and press Enter" />
            <button onClick={send} className="send">Send</button>
          </div>
          {typing && <div className="typing">{typing} is typing…</div>}
        </section>
      </main>
    </div>
  )
}
