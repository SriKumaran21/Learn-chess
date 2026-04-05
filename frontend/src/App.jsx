import React, { useState, useEffect } from 'react';
import { Chess } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';
import './index.css';

const socket = io('http://localhost:3001');

// ── Animated background floating pieces ──
const BG_PIECES = ['♛','♜','♝','♞','♟','♚','♕','♖','♗','♘'];
const FloatingPieces = () => (
  <div className="chess-bg" aria-hidden="true">
    {BG_PIECES.map((piece, i) => (
      <span
        key={i}
        className="float-piece"
        style={{
          left: `${(i * 11 + 5) % 100}%`,
          animationDuration: `${18 + i * 4}s`,
          animationDelay:    `${-i * 2.5}s`,
          fontSize:          `${4 + (i % 3) * 2}rem`,
        }}
      >
        {piece}
      </span>
    ))}
  </div>
);

// ── Login Screen ──
const LoginScreen = ({ onJoin }) => {
  const [roomId, setRoomId]   = useState('');
  const [role, setRole]       = useState('student');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (roomId.trim()) onJoin(roomId.trim().toUpperCase(), role);
  };

  return (
    <div className="login-screen">
      <FloatingPieces />
      <motion.div
        className="login-card"
        initial={{ opacity: 0, y: 32, scale: 0.96 }}
        animate={{ opacity: 1, y: 0,  scale: 1 }}
        transition={{ duration: 0.55, ease: [0.4, 0, 0.2, 1] }}
      >
        <div className="login-header">
          <motion.div
            className="login-crown"
            animate={{ rotate: [0, -5, 5, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
          >
            ♛
          </motion.div>
          <h1 className="login-title">
            Chess<span>Master</span>
          </h1>
          <p className="login-subtitle">Live Interactive Learning Platform</p>
        </div>

        <form onSubmit={handleSubmit}>
          <span className="role-label">Join As</span>
          <div className="role-grid">
            {[
              { id: 'teacher', icon: '♔', label: 'Teacher' },
              { id: 'student', icon: '♟', label: 'Student' },
            ].map(({ id, icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setRole(id)}
                className={`role-btn ${role === id ? `active-${id}` : ''}`}
              >
                <span className="role-icon">{icon}</span>
                <span className="role-name">{label}</span>
              </button>
            ))}
          </div>

          <div className="input-group">
            <span className="role-label">Session ID</span>
            <input
              id="session-id-input"
              type="text"
              className="input-field"
              placeholder="e.g. CLASS-101"
              value={roomId}
              onChange={e => setRoomId(e.target.value)}
              required
              autoComplete="off"
              autoFocus
            />
          </div>

          <motion.button
            type="submit"
            id="join-session-btn"
            className="btn-enter"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            ♚ Enter Session
          </motion.button>
        </form>
      </motion.div>
    </div>
  );
};

// ── Session Screen ──
const SessionScreen = ({ roomId, role }) => {
  const [game, setGame]       = useState(new Chess());
  const [arrows, setArrows]   = useState([]);
  const [squares, setSquares] = useState({});
  const [orientation, setOrientation] = useState(role === 'teacher' ? 'white' : 'black');
  const [messages, setMessages] = useState([]);
  const [input, setInput]     = useState('');
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    socket.emit('join-room', roomId);

    socket.on('connect',       () => setConnected(true));
    socket.on('disconnect',    () => setConnected(false));

    socket.on('room-state', (state) => {
      setGame(state.fen && state.fen !== 'start' ? new Chess(state.fen) : new Chess());
      setArrows(state.arrows  || []);
      setSquares(state.squares || {});
    });

    socket.on('move', (move) => {
      setGame(prev => {
        const g = new Chess(prev.fen());
        try { g.move(move); } catch(e) {}
        return g;
      });
      setArrows([]);
      setSquares({});
    });

    socket.on('update-drawings', ({ arrows: a, squares: s }) => {
      setArrows(a  || []);
      setSquares(s || {});
    });

    setConnected(socket.connected);

    return () => {
      socket.off('connect'); socket.off('disconnect');
      socket.off('room-state'); socket.off('move');
      socket.off('update-drawings');
    };
  }, [roomId]);

  // ── Chess actions ──
  const onDrop = (from, to) => {
    const g = new Chess(game.fen());
    try {
      const move = g.move({ from, to, promotion: 'q' });
      if (!move) return false;
      setGame(g);
      setArrows([]); setSquares({});
      socket.emit('move', { roomId, move });
      return true;
    } catch { return false; }
  };

  const onArrowsChange = (newArrows) => {
    setArrows(newArrows);
    socket.emit('update-drawings', { roomId, arrows: newArrows, squares });
  };

  const onSquareRightClick = (sq) => {
    const colour = 'rgba(245, 200, 66, 0.45)';
    const next   = { ...squares };
    if (next[sq]?.background === colour) delete next[sq];
    else next[sq] = { background: colour, backgroundColor: colour };
    setSquares(next);
    socket.emit('update-drawings', { roomId, arrows, squares: next });
  };

  const clearDrawings = () => {
    setArrows([]); setSquares({});
    socket.emit('update-drawings', { roomId, arrows: [], squares: {} });
  };

  const resetBoard = () => {
    setGame(new Chess());
    clearDrawings();
    socket.emit('reset-board', roomId);
  };

  // ── Chat ──
  const sendMsg = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    setMessages(m => [...m, {
      text: input.trim(),
      self: true,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }]);
    setInput('');
  };

  // ── Derived state ──
  const isCheck     = game.isCheck();
  const isCheckmate = game.isCheckmate();
  const isDraw      = game.isDraw();
  const turn        = game.turn(); // 'w' or 'b'

  const statusText  = isCheckmate ? 'CHECKMATE' : isDraw ? 'DRAW' : isCheck ? 'CHECK!' : 'ACTIVE';
  const statusClass = isCheckmate || isDraw ? 'end' : isCheck ? 'check' : 'active';

  return (
    <div className="session-screen">
      {/* ── Header ── */}
      <header className="session-header">
        <div className="hdr-brand">
          <div className="hdr-crown">♛</div>
          <div>
            <div className="hdr-title">Chess Master</div>
            <div className="hdr-room">Room: {roomId}</div>
          </div>
        </div>

        <div className="hdr-center">
          <div className={`status-pill ${connected ? 'live' : ''}`}>
            <span className="status-dot" style={{ background: connected ? '#5aeda0' : '#f87171' }}/>
            {connected ? 'Live Sync' : 'Connecting…'}
          </div>
          <span className={`role-badge ${role}`}>{role}</span>
        </div>

        <div className="hdr-actions">
          <button id="leave-session-btn" className="btn-leave" onClick={() => window.location.reload()}>
            ✕ Leave
          </button>
        </div>
      </header>

      {/* ── Left Panel ── */}
      <motion.aside
        className="panel-left"
        initial={{ x: -24, opacity: 0 }}
        animate={{ x: 0,   opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
      >
        {/* Teacher Video */}
        <div className="video-block teacher-vid">
          <div className="video-placeholder-inner">
            <div className="vid-icon">📹</div>
            <div className="vid-label">Awaiting video stream…</div>
          </div>
          <div className="vid-tag">
            <span className="vid-name t">Teacher</span>
            <span className="mic-indicator on">🎙</span>
          </div>
        </div>

        {/* Student Video */}
        <div className="video-block student-vid">
          <div className="video-placeholder-inner">
            <div className="vid-icon" style={{ fontSize: '1.8rem' }}>👤</div>
            <div className="vid-label">Your camera is off</div>
          </div>
          <div className="vid-tag">
            <span className="vid-name s">You</span>
            <span className="mic-indicator off">🔇</span>
          </div>
        </div>

        {/* Lesson Notes */}
        <div className="lesson-notes">
          <h4>♟ Lesson Notes</h4>
          <div className="note-card">
            <strong style={{ color: 'var(--gold-mid)' }}>Today's Topic:</strong><br />
            The Sicilian Defense — understanding pawn structures and counterplay from Black's perspective.
          </div>
          <div className="note-card" style={{ marginTop: '0.5rem' }}>
            💡 <em>Right-click on the board to highlight squares or draw arrows. All annotations sync instantly.</em>
          </div>
        </div>
      </motion.aside>

      {/* ── Center Panel ── */}
      <motion.main
        className="panel-center"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0,  opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        {/* Teacher toolbar */}
        {role === 'teacher' && (
          <div id="teacher-toolbar" className="teacher-toolbar">
            <span className="toolbar-label">♔ Teacher Tools</span>

            <button id="clear-board-btn" className="tool-btn danger" onClick={clearDrawings}>
              ✕ Clear Arrows
            </button>

            <button id="reset-game-btn" className="tool-btn gold" onClick={resetBoard}>
              ↺ Reset Game
            </button>

            <div className="tool-separator" />

            <button
              id="flip-board-btn"
              className="tool-btn"
              onClick={() => setOrientation(o => o === 'white' ? 'black' : 'white')}
            >
              ⇅ Flip Board
            </button>
          </div>
        )}

        {/* Board */}
        <div className="board-wrapper">
          <div className="board-frame">
            <Chessboard
              position={game.fen()}
              onPieceDrop={onDrop}
              boardOrientation={orientation}
              customArrows={arrows}
              customSquareStyles={squares}
              onArrowsChange={onArrowsChange}
              onSquareRightClick={onSquareRightClick}
              customDarkSquareStyle={{  backgroundColor: '#b58863' }}
              customLightSquareStyle={{ backgroundColor: '#f0d9b5' }}
              customBoardStyle={{
                borderRadius: '4px',
                boxShadow: '0 0 30px rgba(0,0,0,0.8)',
              }}
              animationDuration={250}
            />
            {role === 'teacher' && arrows.length === 0 && Object.keys(squares).length === 0 && (
              <div className="board-hint">
                Right-click + drag to draw arrows · Right-click square to highlight
              </div>
            )}
          </div>
        </div>

        {/* Status Bar */}
        <div className="status-bar">
          <div className="turn-display">
            <div className={`turn-piece ${turn === 'w' ? 'white' : 'black'}`}>
              {turn === 'w' ? '♔' : '♚'}
            </div>
            <div className="turn-info">
              <span className="turn-label">Current Turn</span>
              <span className="turn-text">{turn === 'w' ? 'White' : 'Black'} to move</span>
            </div>
          </div>

          <div className="status-divider" />

          <div className="game-status">
            <span className="game-status-label">Game Status</span>
            <span className={`game-status-val ${statusClass}`}>{statusText}</span>
          </div>
        </div>
      </motion.main>

      {/* ── Right Panel: Chat ── */}
      <motion.aside
        className="panel-right"
        initial={{ x: 24, opacity: 0 }}
        animate={{ x: 0,  opacity: 1 }}
        transition={{ duration: 0.5, delay: 0.3 }}
      >
        <div className="chat-header">
          <span className="chat-title">♟ Live Chat</span>
          <span className="chat-live-tag">● REC</span>
        </div>

        <div className="chat-messages" id="chat-messages">
          <div className="chat-date-sep">Session Started</div>

          <div className="sys-msg">
            <strong>System:</strong> Welcome to room <strong>{roomId}</strong>!
            Right-click the board to draw arrows &amp; highlight squares — annotations sync instantly for everyone.
          </div>

          <AnimatePresence initial={false}>
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                className={`msg-bubble ${msg.self ? 'self' : 'other'}`}
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
              >
                <div className="msg-meta">
                  <span>{msg.self ? 'You' : 'Teacher'}</span>
                  <span>·</span>
                  <span>{msg.time}</span>
                </div>
                <div className="msg-text">{msg.text}</div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <form className="chat-input-area" onSubmit={sendMsg}>
          <input
            id="chat-input"
            type="text"
            className="chat-input"
            placeholder="Ask a question…"
            value={input}
            onChange={e => setInput(e.target.value)}
          />
          <button
            id="chat-send-btn"
            type="submit"
            className="chat-send-btn"
            disabled={!input.trim()}
          >
            ➤
          </button>
        </form>
      </motion.aside>
    </div>
  );
};

// ── Root App ──
const App = () => {
  const [session, setSession] = useState(null); // { roomId, role }

  const handleJoin = (roomId, role) => {
    socket.emit('join-room', roomId);
    setSession({ roomId, role });
  };

  return session
    ? <SessionScreen roomId={session.roomId} role={session.role} />
    : <LoginScreen onJoin={handleJoin} />;
};

export default App;
