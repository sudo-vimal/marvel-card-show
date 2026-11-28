import React, { useState, useEffect } from 'react';
import { Sparkles, Users, Shield, Link2, ArrowRight, AlertCircle } from 'lucide-react';
import { socket, saveSession } from '../socket';

export default function HomePage({
  initialInviteCode,
  systemBanner,
  onClearSystemBanner,
  onJoinedRoom
}) {
  const [activeTab, setActiveTab] = useState(initialInviteCode ? 'join' : 'create');
  const [createName, setCreateName] = useState('');
  const [joinName, setJoinName] = useState('');
  const [roomCode, setRoomCode] = useState(initialInviteCode || '');
  const [inviteStatus, setInviteStatus] = useState(null); // null | 'checking' | 'valid' | 'invalid'
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!initialInviteCode) return;
    setActiveTab('join');
    setRoomCode(initialInviteCode.toUpperCase());
    setInviteStatus('checking');

    fetch(`/api/rooms/${encodeURIComponent(initialInviteCode)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.exists) {
          setInviteStatus('valid');
          setRoomCode(data.code);
        } else {
          setInviteStatus('invalid');
          setError(data.error || 'This invitation link is invalid or has expired.');
        }
      })
      .catch(() => setInviteStatus('invalid'));
  }, [initialInviteCode]);

  const handleCreateRoom = (e) => {
    e.preventDefault();
    setError('');
    if (!createName.trim()) {
      setError('Please enter your hero name.');
      return;
    }

    setLoading(true);
    socket.emit('room:create', { playerName: createName }, (response) => {
      setLoading(false);
      if (response?.error) {
        setError(response.error);
        return;
      }
      saveSession(response.session);
      onJoinedRoom(response.room, response.session);
    });
  };

  const handleJoinRoom = (e) => {
    e.preventDefault();
    setError('');
    if (!roomCode.trim()) {
      setError('Please enter a room code.');
      return;
    }
    if (!joinName.trim()) {
      setError('Please enter your hero name.');
      return;
    }

    setLoading(true);
    socket.emit(
      'room:join',
      { roomCode: roomCode.trim(), playerName: joinName },
      (response) => {
        setLoading(false);
        if (response?.error) {
          setError(response.error);
          return;
        }
        saveSession(response.session);
        onJoinedRoom(response.room, response.session);
      }
    );
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-10">
      {/* Header */}
      <div className="text-center max-w-2xl mb-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-marvel-red/15 border border-marvel-red/40 text-marvel-red text-xs font-semibold tracking-widest uppercase mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          4–10 Players • Real-Time Multiplayer
        </div>
        <h1 className="font-display text-4xl sm:text-6xl font-black tracking-tight uppercase bg-gradient-to-r from-white via-slate-100 to-marvel-gold bg-clip-text text-transparent">
          Marvel Card Show
        </h1>
        <p className="text-slate-400 mt-3 text-sm sm:text-base">
          Pass clockwise. Assemble three matching Avengers or Villains. Hit{' '}
          <span className="text-marvel-gold font-bold">SHOW</span> first before the multiverse reacts.
        </p>
      </div>

      {/* Main Card Container */}
      <div className="w-full max-w-md bg-marvel-panel/90 backdrop-blur-md border border-marvel-border rounded-2xl shadow-2xl overflow-hidden">
        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-marvel-border">
          <button
            type="button"
            onClick={() => {
              setActiveTab('create');
              setError('');
            }}
            className={`py-4 text-sm font-bold tracking-wider uppercase transition flex items-center justify-center gap-2 ${
              activeTab === 'create'
                ? 'bg-marvel-red text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Shield className="w-4 h-4" />
            Create Room
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('join');
              setError('');
            }}
            className={`py-4 text-sm font-bold tracking-wider uppercase transition flex items-center justify-center gap-2 ${
              activeTab === 'join'
                ? 'bg-marvel-red text-white'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Users className="w-4 h-4" />
            Join Room
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {systemBanner && (
            <div className="mb-5 flex items-center justify-between gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-amber-300 text-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{systemBanner}</span>
              </div>
              {onClearSystemBanner && (
                <button
                  type="button"
                  onClick={onClearSystemBanner}
                  className="text-amber-200 hover:text-white font-bold px-1.5"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {inviteStatus === 'valid' && activeTab === 'join' && (
            <div className="mb-5 flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
              <Link2 className="w-4 h-4 shrink-0" />
              <span>
                Invite link verified for room <strong className="font-mono">{roomCode}</strong>. Enter your name to join.
              </span>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-center gap-2.5 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {activeTab === 'create' ? (
            <form onSubmit={handleCreateRoom} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Your Player Name
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g., Tony Stark"
                  className="w-full px-4 py-3 rounded-xl bg-marvel-dark border border-marvel-border text-white placeholder-slate-500 focus:outline-none focus:border-marvel-red transition"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-5 rounded-xl bg-marvel-red hover:bg-red-600 disabled:opacity-50 font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg shadow-marvel-red/25 transition"
              >
                {loading ? 'Creating Room...' : 'Create Multiplayer Room'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinRoom} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Room Code
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="MARVEL-82KX"
                  className="w-full px-4 py-3 rounded-xl bg-marvel-dark border border-marvel-border font-mono uppercase tracking-widest text-white placeholder-slate-500 focus:outline-none focus:border-marvel-red transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Your Player Name
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="e.g., Peter Parker"
                  className="w-full px-4 py-3 rounded-xl bg-marvel-dark border border-marvel-border text-white placeholder-slate-500 focus:outline-none focus:border-marvel-red transition"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-5 rounded-xl bg-marvel-red hover:bg-red-600 disabled:opacity-50 font-bold uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg shadow-marvel-red/25 transition"
              >
                {loading ? 'Joining Room...' : 'Join Waiting Lobby'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
