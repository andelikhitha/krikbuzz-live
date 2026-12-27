
import { useState, useEffect, useCallback, useRef } from 'react'
import './App.css'

// Local development uses localhost.
// Production automatically connects to the deployed Render backend.
const API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV
    ? 'http://localhost:5000/api'
    : 'https://krikbuzz-live-api-kil3.onrender.com/api')

const WS_URL =
  import.meta.env.VITE_WS_URL ||
  (import.meta.env.DEV
    ? 'ws://localhost:5000/ws'
    : 'wss://krikbuzz-live-api-kil3.onrender.com/ws')

const MAX_OVERS = 20

function App() {
  const [isLogin, setIsLogin] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [user, setUser] = useState(() =>
    JSON.parse(localStorage.getItem('user') || 'null')
  )

  const [matches, setMatches] = useState([])
  const [selectedMatchId, setSelectedMatchId] = useState('')
  const [match, setMatch] = useState(null)
  const [balls, setBalls] = useState([])
  const [connection, setConnection] = useState('Connecting')

  const [prediction, setPrediction] = useState('')
  const [predictionMessage, setPredictionMessage] = useState('')
  const [predictionLoading, setPredictionLoading] = useState(false)

  const [leaderboard, setLeaderboard] = useState([])
  const [leaderboardError, setLeaderboardError] = useState('')

  const [simulationLoading, setSimulationLoading] = useState(false)
  const [simulationMessage, setSimulationMessage] = useState('')

  const [chatMessages, setChatMessages] = useState([])
  const [chatText, setChatText] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [chatSending, setChatSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const chatEndRef = useRef(null)

  const [aiQuestion, setAiQuestion] = useState('')
  const [aiMessages, setAiMessages] = useState([])
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState('')
  const aiEndRef = useRef(null)

  const [activePage, setActivePage] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [team1Name, setTeam1Name] = useState('')
  const [team1Short, setTeam1Short] = useState('')
  const [team2Name, setTeam2Name] = useState('')
  const [team2Short, setTeam2Short] = useState('')
  const [venue, setVenue] = useState('')
  const [creatingMatch, setCreatingMatch] = useState(false)
  const [createMessage, setCreateMessage] = useState('')

  const lastSeqRef = useRef(0)
  const token = localStorage.getItem('token')

  const navigateTo = page => {
    setActivePage(page)
    setSidebarOpen(false)
  }

  const addChatMessage = useCallback(message => {
    if (!message || !message.text) return

    setChatMessages(previous => {
      const messageId = message._id || message.id

      if (
        messageId &&
        previous.some(item => (item._id || item.id) === messageId)
      ) {
        return previous
      }

      const duplicate = previous.some(item =>
        item.text === message.text &&
        String(item.userId) === String(message.userId) &&
        item.createdAt === message.createdAt
      )

      if (duplicate) return previous

      return [...previous, message].slice(-100)
    })
  }, [])

  const loadChat = useCallback(async () => {
    if (!selectedMatchId) {
      setChatMessages([])
      return
    }

    setChatLoading(true)
    setChatError('')

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}/chat`
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to load chat.')
      }

      setChatMessages(data.messages || [])
    } catch (err) {
      setChatError(err.message || 'Unable to load chat messages.')
    } finally {
      setChatLoading(false)
    }
  }, [selectedMatchId])

  const handleSendChat = async event => {
    event.preventDefault()

    const text = chatText.trim()

    if (!text) {
      setChatError('Please enter a message.')
      return
    }

    if (text.length > 500) {
      setChatError('Messages cannot exceed 500 characters.')
      return
    }

    if (!selectedMatchId) return

    setChatSending(true)
    setChatError('')

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ text })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to send message.')
      }

      if (data.chat) addChatMessage(data.chat)

      setChatText('')
    } catch (err) {
      setChatError(err.message || 'Unable to send message.')
    } finally {
      setChatSending(false)
    }
  }

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end'
    })
  }, [chatMessages])

  useEffect(() => {
    aiEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end'
    })
  }, [aiMessages, aiLoading])

  const handleAskAI = async event => {
    event.preventDefault()

    const question = aiQuestion.trim()

    if (!question) {
      setAiError('Please enter a question.')
      return
    }

    if (question.length > 500) {
      setAiError('Questions cannot exceed 500 characters.')
      return
    }

    if (!selectedMatchId) {
      setAiError('Please select a match first.')
      return
    }

    setAiLoading(true)
    setAiError('')
    setAiQuestion('')
    setAiMessages(previous => [
      ...previous,
      { type: 'question', text: question, id: `${Date.now()}-question` }
    ])

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}/ask`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({ question })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to get an AI answer.')
      }

      const answer =
        data.answer ||
        data.response ||
        data.result ||
        data.message ||
        'The AI did not return an answer.'

      setAiMessages(previous => [
        ...previous,
        { type: 'answer', text: String(answer), id: `${Date.now()}-answer` }
      ])
    } catch (err) {
      setAiError(err.message || 'Unable to connect to Ask AI.')
    } finally {
      setAiLoading(false)
    }
  }

  const loadMatches = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/matches`)

      if (!response.ok) {
        throw new Error('Unable to load matches.')
      }

      const data = await response.json()

      setMatches(data)

      setSelectedMatchId(previousId => {
        if (previousId && data.some(item => item.matchId === previousId)) {
          return previousId
        }

        const liveMatch = data.find(item => item.status === 'live')

        return liveMatch?.matchId || data[0]?.matchId || ''
      })
    } catch (err) {
      console.error('Match loading error:', err)
    }
  }, [])

  const loadMatch = useCallback(async () => {
    if (!selectedMatchId) {
      setMatch(null)
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}`
      )

      if (!response.ok) {
        throw new Error('Unable to load match details.')
      }

      const data = await response.json()

      setMatch(data)

      setMatches(previous =>
        previous.map(item =>
          item.matchId === data.matchId ? data : item
        )
      )
    } catch (err) {
      console.error('Match details error:', err)
    }
  }, [selectedMatchId])

  const loadBalls = useCallback(async () => {
    if (!selectedMatchId) {
      setBalls([])
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}/balls?since=0`
      )

      if (!response.ok) {
        throw new Error('Unable to load deliveries.')
      }

      const data = await response.json()
      const deliveries = data.balls || []

      setBalls(previous => {
        const ballMap = new Map()

        previous.forEach(ball => ballMap.set(ball.seq, ball))

        deliveries.forEach(ball => {
          const existing = ballMap.get(ball.seq)

          ballMap.set(ball.seq, {
            ...existing,
            ...ball,
            commentary:
              ball.commentary || existing?.commentary || ''
          })
        })

        return Array.from(ballMap.values()).sort(
          (a, b) => a.seq - b.seq
        )
      })

      lastSeqRef.current = Math.max(
        lastSeqRef.current,
        ...deliveries.map(ball => ball.seq),
        0
      )
    } catch (err) {
      console.error('Ball loading error:', err)
    }
  }, [selectedMatchId])

  const loadLeaderboard = useCallback(async () => {
    if (!selectedMatchId) {
      setLeaderboard([])
      return
    }

    try {
      const response = await fetch(
        `${API_URL}/matches/${selectedMatchId}/leaderboard`
      )

      if (!response.ok) {
        throw new Error('Unable to load leaderboard.')
      }

      const data = await response.json()

      setLeaderboard(data.leaderboard || [])
      setLeaderboardError('')
    } catch (err) {
      console.error('Leaderboard error:', err)
      setLeaderboardError('Unable to load leaderboard.')
    }
  }, [selectedMatchId])

  useEffect(() => {
    if (user) loadMatches()
  }, [user, loadMatches])

  useEffect(() => {
    if (!user || !selectedMatchId) return

    setBalls([])
    setLeaderboard([])
    setMatch(null)
    setPrediction('')
    setPredictionMessage('')
    setSimulationMessage('')
    setChatMessages([])
    setChatText('')
    setChatError('')
    setAiMessages([])
    setAiQuestion('')
    setAiError('')
    setConnection('Connecting')

    lastSeqRef.current = 0

    loadMatch()
    loadBalls()
    loadLeaderboard()
    loadChat()
  }, [
    user,
    selectedMatchId,
    loadMatch,
    loadBalls,
    loadLeaderboard,
    loadChat
  ])

  useEffect(() => {
    if (!user) return

    const interval = setInterval(() => {
      loadMatches()
      loadMatch()
    }, 10000)

    return () => clearInterval(interval)
  }, [user, loadMatches, loadMatch])

  useEffect(() => {
    if (!user || !selectedMatchId) return

    let socket
    let reconnectTimer
    let stopped = false

    const connectSocket = () => {
      if (stopped) return

      socket = new WebSocket(
        `${WS_URL}?matchId=${encodeURIComponent(selectedMatchId)}&since=${lastSeqRef.current}`
      )

      socket.onopen = () => setConnection('Live')

      socket.onclose = () => {
        setConnection('Disconnected')

        if (!stopped) {
          reconnectTimer = setTimeout(connectSocket, 2000)
        }
      }

      socket.onerror = () => setConnection('Connection error')

      socket.onmessage = event => {
        try {
          const message = JSON.parse(event.data)

          if (message.type === 'chat') {
            const chatMessage =
              message.chat ||
              message.chatMessage ||
              message.data ||
              message.payload ||
              message

            if (
              chatMessage.matchId &&
              chatMessage.matchId !== selectedMatchId
            ) return

            addChatMessage(chatMessage)
            return
          }

          if (message.type === 'commentary') {
            if (message.matchId !== selectedMatchId) return

            setBalls(previous =>
              previous.map(ball =>
                ball.seq === message.seq
                  ? { ...ball, commentary: message.commentary }
                  : ball
              )
            )

            loadBalls()
            return
          }

          if (message.type !== 'ball') return

          const ball = message.ball || message

          if (ball.matchId !== selectedMatchId) return

          lastSeqRef.current = Math.max(lastSeqRef.current, ball.seq)

          setBalls(previous => {
            const existing = previous.find(item => item.seq === ball.seq)

            if (existing) {
              return previous.map(item =>
                item.seq === ball.seq
                  ? {
                      ...item,
                      ...ball,
                      commentary:
                        ball.commentary || item.commentary || ''
                    }
                  : item
              )
            }

            return [...previous, ball].sort(
              (a, b) => a.seq - b.seq
            )
          })

          if (message.score) {
            const score = message.score

            const applyScore = previous => {
              if (!previous) return previous

              return {
                ...previous,
                runs: score.runs ?? previous.runs,
                wickets: score.wickets ?? previous.wickets,
                legalBalls: score.legalBalls ?? previous.legalBalls,
                currentInnings:
                  score.currentInnings ?? score.innings ?? previous.currentInnings,
                target: score.target ?? previous.target,
                status: score.status ?? previous.status
              }
            }

            setMatch(applyScore)
            setMatches(previous =>
              previous.map(item =>
                item.matchId === selectedMatchId
                  ? applyScore(item)
                  : item
              )
            )
          }

          // Do not reload the match here. The REST response could overwrite
          // the latest WebSocket score snapshot.
          loadLeaderboard()
        } catch (err) {
          console.error('WebSocket message error:', err)
        }
      }
    }

    connectSocket()

    return () => {
      stopped = true
      clearTimeout(reconnectTimer)

      if (socket) socket.close()
    }
  }, [
    user,
    selectedMatchId,
    loadBalls,
    loadLeaderboard,
    addChatMessage
  ])

  const handleSubmit = async event => {
    event.preventDefault()

    setError('')
    setLoading(true)

    try {
      const endpoint = isLogin ? '/auth/login' : '/auth/signup'

      const body = isLogin
        ? { email, password }
        : { name, email, password }

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed.')
      }

      localStorage.setItem('token', data.token)
      localStorage.setItem('user', JSON.stringify(data.user))

      setUser(data.user)
      setPassword('')
    } catch (err) {
      setError(err.message || 'Unable to connect to server.')
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')

    setUser(null)
    setMatch(null)
    setMatches([])
    setSelectedMatchId('')
    setBalls([])
    setLeaderboard([])
    setChatMessages([])
    setChatText('')
    setAiMessages([])
    setAiQuestion('')
    setAiError('')
    setPrediction('')
    setPredictionMessage('')
    setEmail('')
    setPassword('')
    setSidebarOpen(false)

    lastSeqRef.current = 0
  }

  const handleCreateMatch = async event => {
    event.preventDefault()

    setCreatingMatch(true)
    setCreateMessage('')

    try {
      const response = await fetch(`${API_URL}/matches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          team1: { name: team1Name, shortName: team1Short },
          team2: { name: team2Name, shortName: team2Short },
          venue
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Unable to create match.')
      }

      setCreateMessage('Match created successfully!')

      setTeam1Name('')
      setTeam1Short('')
      setTeam2Name('')
      setTeam2Short('')
      setVenue('')

      await loadMatches()

      setSelectedMatchId(data.match.matchId)
      navigateTo('live')
    } catch (err) {
      setCreateMessage(err.message)
    } finally {
      setCreatingMatch(false)
    }
  }

  const handlePrediction = async event => {
    event.preventDefault()

    if (!prediction) {
      setPredictionMessage('Please select a prediction.')
      return
    }

    if (!match || match.status !== 'live') return

    const legalBalls = match.legalBalls || 0
    const nextOver = Math.floor(legalBalls / 6)

    const overStarted = balls.some(
      ball =>
        ball.innings === match.currentInnings &&
        ball.over === nextOver
    )

    if (legalBalls % 6 !== 0) {
      setPredictionMessage(
        'Predictions are locked until the current over is completed.'
      )
      return
    }

    if (overStarted) {
      setPredictionMessage(
        'Predictions are locked because this over has already started.'
      )
      return
    }

    if (nextOver >= MAX_OVERS) {
      setPredictionMessage(
        'No more prediction overs are available in this innings.'
      )
      return
    }

    setPredictionLoading(true)
    setPredictionMessage('')

    try {
      const response = await fetch(
        `${API_URL}/matches/${match.matchId}/predictions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            innings: match.currentInnings,
            over: nextOver,
            bucket: prediction
          })
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Prediction failed.')
      }

      setPredictionMessage(
        `Prediction submitted successfully for Over ${nextOver + 1}!`
      )

      setPrediction('')
      loadLeaderboard()
    } catch (err) {
      setPredictionMessage(err.message)
    } finally {
      setPredictionLoading(false)
    }
  }

  const handleSimulation = async () => {
    if (!match || match.status !== 'live') return

    setSimulationLoading(true)
    setSimulationMessage('')

    try {
      const response = await fetch(
        `${API_URL}/matches/${match.matchId}/simulate`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Simulation failed.')
      }

      setSimulationMessage('Delivery simulated successfully.')

      await loadMatch()
      await loadBalls()
      await loadLeaderboard()
    } catch (err) {
      setSimulationMessage(err.message)
    } finally {
      setSimulationLoading(false)
    }
  }

  const getOvers = legalBalls =>
    `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`

  const currentInningsBalls = balls.filter(
    ball => ball.innings === match?.currentInnings
  )

  const recentBalls = currentInningsBalls.slice(-12).reverse()

  const currentLegalBalls = match?.legalBalls || 0
  const nextOver = Math.floor(currentLegalBalls / 6)

  const nextOverStarted = currentInningsBalls.some(
    ball => ball.over === nextOver
  )

  const predictionWindowOpen =
    match?.status === 'live' &&
    currentLegalBalls % 6 === 0 &&
    !nextOverStarted &&
    nextOver < MAX_OVERS

  const predictionWindowMessage = (() => {
    if (!match || match.status !== 'live') {
      return 'Predictions are closed because this match is not live.'
    }

    if (nextOver >= MAX_OVERS) {
      return 'All 20 overs have been completed. Predictions are closed.'
    }

    if (currentLegalBalls % 6 !== 0) {
      return `Predictions for Over ${nextOver + 1} will open after the current over is completed.`
    }

    if (nextOverStarted) {
      return `Over ${nextOver + 1} has already started. Predictions are locked.`
    }

    return `Predictions are open for Over ${nextOver + 1}. Submit before the first delivery.`
  })()

  const battingTeam =
    match?.battingTeam === 'team1' ? match?.team1 : match?.team2

  const bowlingTeam =
    match?.battingTeam === 'team1' ? match?.team2 : match?.team1

  const requiredRuns = match?.target
    ? Math.max(0, match.target - match.runs)
    : null

  if (!user) {
    return (
      <div className="app-container">
        <header className="navbar">
          <h2>🏏 Krikbuzz Live</h2>
          <span>Every Ball. Every Moment.</span>
        </header>

        <main className="auth-section">
          <div className="auth-card">
            <div className="cricket-icon">🏏</div>

            <h1>{isLogin ? 'Welcome Back!' : 'Join Krikbuzz Live'}</h1>

            <p className="subtitle">
              {isLogin
                ? 'Sign in to experience live cricket action.'
                : 'Create your account and join the cricket community.'}
            </p>

            <div className="auth-tabs">
              <button
                className={isLogin ? 'active' : ''}
                onClick={() => {
                  setIsLogin(true)
                  setError('')
                }}
              >
                Login
              </button>

              <button
                className={!isLogin ? 'active' : ''}
                onClick={() => {
                  setIsLogin(false)
                  setError('')
                }}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {!isLogin && (
                <div className="form-group">
                  <label htmlFor="name">Full Name</label>
                  <input
                    id="name"
                    value={name}
                    onChange={event => setName(event.target.value)}
                    placeholder="Enter your name"
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={event => setEmail(event.target.value)}
                  placeholder="Enter your email"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="Enter your password"
                  minLength={8}
                  required
                />
              </div>

              {error && <p className="error-message">{error}</p>}

              <button className="submit-btn" disabled={loading}>
                {loading
                  ? 'Please wait...'
                  : isLogin
                    ? 'Login'
                    : 'Create Account'}
              </button>
            </form>

            <p className="switch-text">
              {isLogin ? "Don't have an account?" : 'Already registered?'}
              <button
                onClick={() => {
                  setIsLogin(!isLogin)
                  setError('')
                }}
              >
                {isLogin ? ' Sign Up' : ' Login'}
              </button>
            </p>
          </div>
        </main>

        <footer>© 2026 Krikbuzz Live. Made for cricket fans.</footer>
      </div>
    )
  }

  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '🏠' },
    { id: 'live', label: 'Live Match', icon: '🏏' },
    { id: 'chat', label: 'Live Chat', icon: '💬' },
    { id: 'ask', label: 'Ask AI', icon: '🤖' },
    { id: 'predictions', label: 'Predictions', icon: '🎯' },
    { id: 'leaderboard', label: 'Leaderboard', icon: '🏆' },
    ...(user.role === 'admin'
      ? [{ id: 'admin', label: 'Admin Panel', icon: '⚙️' }]
      : [])
  ]

  const pageTitles = {
    dashboard: 'Dashboard',
    live: 'Live Match',
    chat: 'Live Chat',
    ask: 'Ask the Match AI',
    predictions: 'Predictions',
    leaderboard: 'Leaderboard',
    admin: 'Admin Panel'
  }

  return (
    <div className={`dashboard app-shell ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <span className="sidebar-brand-icon">🏏</span>
          <div>
            <h2>Krikbuzz Live</h2>
            <p>Every Ball. Every Moment.</p>
          </div>
        </div>

        <div className="sidebar-user">
          <div className="sidebar-avatar">
            {(user.name || 'U').charAt(0).toUpperCase()}
          </div>

          <div className="sidebar-user-details">
            <strong>{user.name}</strong>
            <span>{user.role}</span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          <span className="sidebar-section-label">MENU</span>

          {navigationItems.map(item => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-link ${activePage === item.id ? 'active' : ''}`}
              onClick={() => navigateTo(item.id)}
            >
              <span className="sidebar-link-icon">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button className="sidebar-logout" onClick={handleLogout}>
          <span>↪</span> Logout
        </button>
      </aside>

      {sidebarOpen && (
        <button
          type="button"
          className="sidebar-overlay"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              aria-label={sidebarOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(previous => !previous)}
            >
              {sidebarOpen ? '✕' : '☰'}
            </button>

            <div>
              <h1>{pageTitles[activePage] || 'Dashboard'}</h1>
              <p>Welcome back, {user.name}</p>
            </div>
          </div>

          <div className="topbar-status">
            <span className={`live-status ${connection === 'Live' ? 'connected' : ''}`}>
              <span className="status-dot"></span>
              {connection}
            </span>
          </div>
        </header>

        <main className="dashboard-content">
          <section className="panel match-selector-panel">
            <div className="panel-heading">
              <h2>🏏 Select Match</h2>
              <span>{matches.length} match(es)</span>
            </div>

            {matches.length > 0 ? (
              <select
                value={selectedMatchId}
                onChange={event => setSelectedMatchId(event.target.value)}
                className="match-selector"
                aria-label="Select a match"
              >
                {matches.map(item => (
                  <option key={item.matchId} value={item.matchId}>
                    {item.team1.name} vs {item.team2.name} · {item.status.toUpperCase()}
                  </option>
                ))}
              </select>
            ) : (
              <p className="empty-state">No matches available yet.</p>
            )}
          </section>

          {activePage === 'admin' && user.role === 'admin' && (
            <section className="panel admin-panel page-panel">
              <h2>➕ Create New Match</h2>
              <p>Create a new T20 match. The match will start immediately.</p>

              <form className="admin-form" onSubmit={handleCreateMatch}>
                <div className="form-group">
                  <label htmlFor="team1Name">Team 1 Name</label>
                  <input id="team1Name" value={team1Name} onChange={event => setTeam1Name(event.target.value)} placeholder="Example: India" required />
                </div>

                <div className="form-group">
                  <label htmlFor="team1Short">Team 1 Short Name</label>
                  <input id="team1Short" value={team1Short} onChange={event => setTeam1Short(event.target.value)} placeholder="Example: IND" maxLength={5} required />
                </div>

                <div className="form-group">
                  <label htmlFor="team2Name">Team 2 Name</label>
                  <input id="team2Name" value={team2Name} onChange={event => setTeam2Name(event.target.value)} placeholder="Example: Australia" required />
                </div>

                <div className="form-group">
                  <label htmlFor="team2Short">Team 2 Short Name</label>
                  <input id="team2Short" value={team2Short} onChange={event => setTeam2Short(event.target.value)} placeholder="Example: AUS" maxLength={5} required />
                </div>

                <div className="form-group">
                  <label htmlFor="venue">Venue</label>
                  <input id="venue" value={venue} onChange={event => setVenue(event.target.value)} placeholder="Enter stadium or venue" required />
                </div>

                <button className="submit-btn" type="submit" disabled={creatingMatch}>
                  {creatingMatch ? 'Creating Match...' : 'Create New Match'}
                </button>
              </form>

              {createMessage && <p className="prediction-message">{createMessage}</p>}

              <div className="match-history">
                <h3>Match History</h3>

                {matches.length > 0 ? (
                  <div className="match-history-list">
                    {matches.map(item => (
                      <div className="match-history-item" key={item.matchId}>
                        <div className="match-history-details">
                          <strong>{item.team1.shortName} vs {item.team2.shortName}</strong>
                          <span>{item.venue} · {item.format}</span>
                        </div>
                        <span className={`match-status ${item.status}`}>{item.status}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>No match history available.</p>
                )}
              </div>

              <div className="admin-simulation">
                <h3>Manual Match Controls</h3>
                <p>Generate a delivery manually for testing.</p>

                <button className="submit-btn" onClick={handleSimulation} disabled={simulationLoading || !match || match.status !== 'live'}>
                  {simulationLoading ? 'Simulating...' : 'Simulate Delivery'}
                </button>

                {simulationMessage && <p className="prediction-message">{simulationMessage}</p>}
              </div>
            </section>
          )}

          {activePage !== 'admin' && !match && (
            <div className="panel empty-state">
              {matches.length === 0 ? 'No matches are available yet.' : 'Loading selected match...'}
            </div>
          )}

          {match && (
            <>
              {activePage === 'dashboard' && (
                <>
                  <section className="overview-grid">
                    <div className="panel overview-card">
                      <span className="overview-label">CURRENT MATCH</span>
                      <h2>{match.team1.shortName} vs {match.team2.shortName}</h2>
                      <p>{match.venue}</p>
                      <span className="overview-live">● {match.status}</span>
                    </div>

                    <div className="panel overview-card">
                      <span className="overview-label">CURRENT SCORE</span>
                      <h2>{battingTeam?.shortName || battingTeam?.name}</h2>
                      <strong className="overview-score">{match.runs}/{match.wickets}</strong>
                      <p>Overs {getOvers(match.legalBalls)}</p>
                    </div>

                    <div className="panel overview-card">
                      <span className="overview-label">YOUR POINTS</span>
                      <strong className="overview-score">{user.points ?? 0}</strong>
                      <p>Prediction points</p>
                    </div>
                  </section>

                  <section className="panel dashboard-welcome">
                    <h2>Welcome to Krikbuzz Live</h2>
                    <p>Follow the match, predict the next over, and compete with other fans.</p>
                    <button className="submit-btn" onClick={() => navigateTo('live')}>View Live Match</button>
                  </section>
                </>
              )}

              {activePage === 'live' && (
                <>
                  <section className="score-card">
                    <div className="match-label">
                      <span>{match.format} · {match.status.toUpperCase()} MATCH</span>
                      <span>{match.venue}</span>
                    </div>

                    <div className="teams-heading">
                      <div className="team">
                        <span className="team-flag">🏏</span>
                        <h2>{match.team1.shortName}</h2>
                        <p>{match.team1.name}</p>
                      </div>

                      <div className="versus">VS</div>

                      <div className="team">
                        <span className="team-flag">🏏</span>
                        <h2>{match.team2.shortName}</h2>
                        <p>{match.team2.name}</p>
                      </div>
                    </div>

                    <div className="current-score">
                      <span>{battingTeam?.name} · Innings {match.currentInnings}</span>
                      <h1>{match.runs}/{match.wickets}</h1>
                      <p>Overs {getOvers(match.legalBalls)}</p>
                    </div>

                    {match.target && (
                      <div className="target-info">
                        <div><span>Target</span><strong>{match.target}</strong></div>
                        <div><span>Runs Required</span><strong>{requiredRuns}</strong></div>
                        <div><span>Overs Remaining</span><strong>{getOvers(Math.max(0, 120 - match.legalBalls))}</strong></div>
                      </div>
                    )}

                    <div className="innings-score">
                      {match.inningsScores?.map(score => (
                        <div key={score.innings}>
                          <span>Innings {score.innings}</span>
                          <strong>{score.runs}/{score.wickets}</strong>
                          <span>Overs {getOvers(score.legalBalls)}</span>
                        </div>
                      ))}
                    </div>

                    {match.status === 'completed' && (
                      <div className="match-result">
                        <h2>Match Completed</h2>
                        <p>{match.result || 'Match has ended.'}</p>
                      </div>
                    )}
                  </section>

                  <section className="dashboard-grid">
                    <div className="panel commentary-panel">
                      <div className="panel-heading">
                        <h2>Ball-by-Ball Commentary</h2>
                        {match.status === 'live' && <span className="live-tag">LIVE</span>}
                      </div>

                      <div className="recent-balls">
                        {recentBalls.length > 0 ? (
                          recentBalls.map(ball => (
                            <div className="ball-item" key={ball.seq}>
                              <div className={`ball-runs ${ball.wicket ? 'wicket' : ''}`}>
                                {ball.wicket ? 'W' : ball.totalRuns === 0 ? '•' : ball.totalRuns}
                              </div>

                              <div className="ball-details">
                                <strong>{ball.bowler} vs {ball.batsman}</strong>
                                <p>
                                  {ball.commentary ||
                                    (ball.wicket
                                      ? 'WICKET! The batter is dismissed.'
                                      : ball.totalRuns === 0
                                        ? 'Dot ball! Good delivery.'
                                        : ball.totalRuns === 4
                                          ? 'FOUR! Beautiful boundary!'
                                          : ball.totalRuns === 6
                                            ? 'SIX! What a shot!'
                                            : `${ball.totalRuns} run${ball.totalRuns === 1 ? '' : 's'} scored.`)}
                                </p>
                                <span>{ball.over}.{ball.ball}{!ball.isLegal && ' · Extra delivery'}</span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="empty-state">Waiting for deliveries...</p>
                        )}
                      </div>
                    </div>

                    <div className="panel match-info-panel">
                      <h2>Match Information</h2>
                      <div className="info-row"><span>Batting</span><strong>{battingTeam?.name}</strong></div>
                      <div className="info-row"><span>Bowling</span><strong>{bowlingTeam?.name}</strong></div>
                      <div className="info-row"><span>Current Innings</span><strong>{match.currentInnings}</strong></div>
                      <div className="info-row"><span>Format</span><strong>{match.format}</strong></div>
                      <div className="info-row"><span>Status</span><strong>{match.status}</strong></div>
                      <div className="info-row"><span>Your Points</span><strong>{user.points ?? 0}</strong></div>
                    </div>
                  </section>
                </>
              )}

              {activePage === 'chat' && (
                <section className="panel fan-chat-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>💬 Live Match Chat</h2>
                      <p className="chat-subtitle">Discuss the match with other fans in real time.</p>
                    </div>
                    <span className="chat-live-indicator">
                      <span className="chat-live-dot"></span>
                      {connection === 'Live' ? 'Connected' : 'Reconnecting'}
                    </span>
                  </div>

                  <div className="chat-match-heading">
                    <strong>{match.team1.shortName} vs {match.team2.shortName}</strong>
                    <span>{match.status.toUpperCase()}</span>
                  </div>

                  <div className="chat-messages" role="log" aria-live="polite" aria-label="Match chat messages">
                    {chatLoading ? (
                      <p className="empty-state">Loading chat messages...</p>
                    ) : chatMessages.length === 0 ? (
                      <p className="empty-state">No messages yet. Start the conversation!</p>
                    ) : (
                      chatMessages.map((item, index) => {
                        const ownMessage =
                          String(item.userId?._id || item.userId) ===
                          String(user._id || user.id)

                        return (
                          <div className={`chat-message ${ownMessage ? 'own-message' : ''}`} key={item._id || item.id || `${item.createdAt}-${index}`}>
                            <div className="chat-message-top">
                              <strong>{item.userName || 'Fan'}{ownMessage && ' (You)'}</strong>
                              <span>
                                {item.createdAt
                                  ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : 'Now'}
                              </span>
                            </div>
                            <p>{item.text}</p>
                          </div>
                        )
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {chatError && <p className="chat-error" role="alert">{chatError}</p>}

                  <form className="chat-form" onSubmit={handleSendChat}>
                    <div className="chat-input-wrapper">
                      <input
                        type="text"
                        value={chatText}
                        onChange={event => {
                          setChatText(event.target.value)
                          if (chatError) setChatError('')
                        }}
                        placeholder="Share your thoughts about the match..."
                        maxLength={500}
                        aria-label="Write a chat message"
                        disabled={chatSending}
                      />
                      <span className="chat-character-count">{chatText.length}/500</span>
                    </div>
                    <button type="submit" className="chat-send-btn" disabled={chatSending || !chatText.trim()}>
                      {chatSending ? 'Sending...' : 'Send'}
                    </button>
                  </form>

                  <p className="chat-note">Messages are moderated. Maximum 5 messages every 10 seconds.</p>
                </section>
              )}

              {activePage === 'ask' && (
                <section className="panel fan-chat-panel page-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>🤖 Ask the Match AI</h2>
                      <p className="chat-subtitle">Ask questions about this match. Answers are based on available match data.</p>
                    </div>
                    <button type="button" className="refresh-btn" onClick={() => {
                      setAiMessages([])
                      setAiError('')
                    }} disabled={aiLoading || aiMessages.length === 0}>
                      Clear
                    </button>
                  </div>

                  <div className="chat-match-heading">
                    <strong>{match.team1.shortName} vs {match.team2.shortName}</strong>
                    <span>{match.status.toUpperCase()}</span>
                  </div>

                  <div className="chat-messages" role="log" aria-live="polite" aria-label="Ask AI conversation">
                    {aiMessages.length === 0 && !aiLoading ? (
                      <div className="empty-state">
                        <p>Ask something about the selected match.</p>
                        <p>Examples: Who is the top scorer? How many runs are required? What is the current run rate?</p>
                      </div>
                    ) : (
                      aiMessages.map(item => (
                        <div className={`chat-message ${item.type === 'question' ? 'own-message' : ''}`} key={item.id}>
                          <div className="chat-message-top">
                            <strong>{item.type === 'question' ? 'You' : 'Krikbuzz AI'}</strong>
                          </div>
                          <p>{item.text}</p>
                        </div>
                      ))
                    )}

                    {aiLoading && <p className="empty-state" role="status">Krikbuzz AI is checking the match data...</p>}
                    <div ref={aiEndRef} />
                  </div>

                  {aiError && <p className="chat-error" role="alert">{aiError}</p>}

                  <form className="chat-form" onSubmit={handleAskAI}>
                    <div className="chat-input-wrapper">
                      <input
                        type="text"
                        value={aiQuestion}
                        onChange={event => {
                          setAiQuestion(event.target.value)
                          if (aiError) setAiError('')
                        }}
                        placeholder="Ask a question about this match..."
                        maxLength={500}
                        aria-label="Ask a question about the match"
                        disabled={aiLoading}
                      />
                      <span className="chat-character-count">{aiQuestion.length}/500</span>
                    </div>
                    <button type="submit" className="chat-send-btn" disabled={aiLoading || !aiQuestion.trim()}>
                      {aiLoading ? 'Thinking...' : 'Ask'}
                    </button>
                  </form>

                  <p className="chat-note">AI answers use the available match data. If the data cannot answer a question, the AI should say so.</p>
                </section>
              )}
            </>
          )}

          {activePage === 'predictions' && (
            <section className="panel prediction-panel page-panel">
              <div className="panel-heading">
                <h2>🏆 Predict the Next Over</h2>
              </div>

              {match?.status === 'live' ? (
                <>
                  <p>{predictionWindowMessage}</p>

                  {predictionWindowOpen && (
                    <p>Predict the total runs scored in Over {nextOver + 1}. Choose one option before the over begins.</p>
                  )}

                  <form onSubmit={handlePrediction}>
                    <div className="prediction-options">
                      {['0-5', '6-10', '11+'].map(option => (
                        <button
                          key={option}
                          type="button"
                          disabled={!predictionWindowOpen || predictionLoading}
                          className={prediction === option ? 'prediction-option selected' : 'prediction-option'}
                          onClick={() => {
                            setPrediction(option)
                            setPredictionMessage('')
                          }}
                        >
                          {option} runs
                        </button>
                      ))}
                    </div>

                    <button type="submit" className="submit-btn prediction-submit" disabled={predictionLoading || !predictionWindowOpen || !prediction}>
                      {predictionLoading ? 'Submitting...' : predictionWindowOpen ? 'Submit Prediction' : 'Predictions Locked'}
                    </button>
                  </form>
                </>
              ) : (
                <p>Predictions are closed because this match is not live.</p>
              )}

              {predictionMessage && <p className="prediction-message" role="status">{predictionMessage}</p>}

              <p className="prediction-rules">Scoring: 10 points for an exact prediction and 3 points for an adjacent bucket.</p>
            </section>
          )}

          {activePage === 'leaderboard' && (
            <section className="panel leaderboard-panel page-panel">
              <div className="panel-heading">
                <h2>🥇 Match Leaderboard</h2>
                <button type="button" className="refresh-btn" onClick={loadLeaderboard}>Refresh</button>
              </div>

              {leaderboardError && <p className="error-message">{leaderboardError}</p>}

              {leaderboard.length > 0 ? (
                <div className="leaderboard-table">
                  <div className="leaderboard-row leaderboard-header">
                    <span>Rank</span>
                    <span>Player</span>
                    <span>Predictions</span>
                    <span>Correct</span>
                    <span>Points</span>
                  </div>

                  {leaderboard.map((player, index) => (
                    <div className="leaderboard-row" key={player.userId}>
                      <span>#{index + 1}</span>
                      <strong>{player.name}</strong>
                      <span>{player.predictionsCount}</span>
                      <span>{player.correctPredictions}</span>
                      <strong>{player.totalPoints}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-state">No predictions yet. Be the first to predict!</p>
              )}
            </section>
          )}
        </main>

        <footer>© 2026 Krikbuzz Live. Made for cricket fans.</footer>
      </div>
    </div>
  )
}

export default App
