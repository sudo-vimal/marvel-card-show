import React, { useState, useEffect } from 'react';
import {
  Copy,
  Check,
  Crown,
  Users,
  CheckCircle2,
  Clock,
  UserX,
  OctagonAlert,
  LogOut,
  Play,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  AlertTriangle
} from 'lucide-react';
import { socket } from '../socket';

const ROUND_PRESETS = [5, 10, 15, 20, 30, 50];

export default function WaitingLobby({ room, session, onExitToHome, onStartGame }) {
  const [copied, setCopied] = useState(false);
  const [roundInput, setRoundInput] = useState(room.totalRounds);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);

  const me = room.players.find((p) => p.id === session.playerId);
  const isHost = Boolean(me?.isHost);
  const readyCount = room.players.filter((p) => p.isReady).length;
  const inviteLink = `${window.location.origin}/join/${room.code}`;

  useEffect(() => {
    setRoundInput(room.totalRounds);
  }, [room.totalRounds]);

  useEffect(() => {
    const handleNotice = (payload) => {
      setNotice(payload.message);
      setTimeout(() => setNotice(''), 3500);
    };
    socket.on('lobby:notice', handleNotice);
    return () => socket.off('lobby:notice', handleNotice);
  }, []);

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleToggleReady = () => {
    setError('');
    socket.emit(
      'lobby:toggle_ready',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken
      },
      (res) => {
        if (res?.error) setError(res.error);
      }
    );
  };

  const handleRoundChange = (newVal) => {
    const num = Number(newVal);
    setRoundInput(newVal);
    if (!Number.isInteger(num) || num < 5 || num > 50) return;

    setError('');
    socket.emit(
      'lobby:set_rounds',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken,
        totalRounds: num
      },
      (res) => {
        if (res?.error) setError(res.error);
      }
    );
  };

  const handleKickPlayer = (targetPlayerId) => {
    setError('');
    socket.emit(
      'lobby:kick_player',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken,
        targetPlayerId
      },
      (res) => {
        if (res?.error) setError(res.error);
      }
    );
  };

  const handleLeaveLobby = () => {
    socket.emit(
      'lobby:leave',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken
      },
      () => {
        onExitToHome();
      }
    );
  };

  const handleTerminateRoom = () => {
    socket.emit(
      'room:terminate',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken
      },
      (res) => {
        if (res?.error) {
          setError(res.error);
          setShowTerminateConfirm(false);
        } else {
          onExitToHome();
        }
      }
    );
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left & Center: Room Info + Player Roster */}
        <div className="lg:col-span-2 bg-marvel-panel/95 border border-marvel-border rounded-2xl p-6 shadow-2xl flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-marvel-border pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Waiting Lobby • Room Code
                </span>
                <h1 className="font-display text-2xl sm:text-3xl font-black text-marvel-gold tracking-wider">
                  {room.code}
                </h1>
              </div>

              {isHost ? (
                <button
                  type="button"
                  onClick={() => setShowTerminateConfirm(true)}
                  className="px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition"
                >
                  <OctagonAlert className="w-4 h-4" />
                  Terminate Game
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleLeaveLobby}
                  className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-marvel-border text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition"
                >
                  <LogOut className="w-4 h-4" />
                  Exit Lobby
                </button>
              )}
            </div>

            {/* Invitation Link Box */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Share Invitation Link
              </label>
              <div className="p-2.5 pl-3.5 rounded-xl bg-marvel-dark border border-marvel-border flex items-center justify-between gap-3">
                <span className="text-xs font-mono text-slate-300 truncate">{inviteLink}</span>
                <button
                  type="button"
                  onClick={copyInvite}
                  className="shrink-0 px-3.5 py-2 rounded-lg bg-marvel-red hover:bg-red-600 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>

            {/* Toast / Error Banners */}
            {notice && (
              <div className="px-3.5 py-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs font-medium">
                {notice}
              </div>
            )}
            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-medium">
                {error}
              </div>
            )}

            {/* Players List */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                  <Users className="w-4 h-4 text-marvel-red" />
                  Players ({room.players.length}/10)
                </span>
                <span className="text-xs font-semibold text-emerald-400">
                  {readyCount}/{room.players.length} Ready
                </span>
              </div>

              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {room.players.map((player) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border transition ${
                      player.isReady
                        ? 'bg-emerald-950/25 border-emerald-500/35'
                        : 'bg-marvel-dark/90 border-marvel-border'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        title={player.connected ? 'Online' : 'Reconnecting...'}
                        className={player.connected ? 'text-emerald-400' : 'text-amber-400'}
                      >
                        {player.connected ? (
                          <Wifi className="w-3.5 h-3.5" />
                        ) : (
                          <WifiOff className="w-3.5 h-3.5" />
                        )}
                      </span>

                      <span className="font-semibold text-sm truncate">{player.name}</span>

                      {player.id === session.playerId && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200">
                          YOU
                        </span>
                      )}

                      {player.isHost && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-marvel-gold/15 text-marvel-gold border border-marvel-gold/30">
                          <Crown className="w-3 h-3" />
                          HOST
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {player.isReady ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          READY
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400">
                          <Clock className="w-4 h-4" />
                          NOT READY
                        </span>
                      )}

                      {/* Host Kick Button for Non-Host Players */}
                      {isHost && !player.isHost && (
                        <button
                          type="button"
                          onClick={() => handleKickPlayer(player.id)}
                          title={`Remove ${player.name}`}
                          className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/25 transition"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-marvel-border text-xs text-slate-400 flex items-center justify-between">
            <span>Minimum 4 players required to begin.</span>
            <span>Host also plays & must mark Ready.</span>
          </div>
        </div>

        {/* Right Column: Match Settings & Action Controls */}
        <div className="bg-marvel-panel/95 border border-marvel-border rounded-2xl p-6 shadow-2xl flex flex-col justify-between space-y-6">
          <div className="space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
                <SlidersHorizontal className="w-4 h-4 text-marvel-gold" />
                Match Configuration
              </div>

              <div className="p-4 rounded-xl bg-marvel-dark border border-marvel-border space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Total Rounds</span>
                  <span className="font-display text-xl font-black text-marvel-gold">
                    {room.totalRounds}
                  </span>
                </div>

                {isHost ? (
                  <>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={roundInput}
                      onChange={(e) => handleRoundChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-marvel-panel border border-marvel-border text-sm font-bold text-white focus:outline-none focus:border-marvel-gold"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      {ROUND_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleRoundChange(preset)}
                          className={`py-1.5 rounded-lg text-xs font-bold border transition ${
                            room.totalRounds === preset
                              ? 'bg-marvel-gold text-black border-marvel-gold'
                              : 'bg-marvel-panel text-slate-300 border-marvel-border hover:border-slate-500'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Allowed range: 5 to 50 rounds.
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    Selected by the room host (5–50 rounds).
                  </p>
                )}
              </div>
            </div>

            {/* Player Readiness Toggle */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                Your Status
              </span>
              <button
                type="button"
                onClick={handleToggleReady}
                className={`w-full py-3.5 px-4 rounded-xl font-bold uppercase tracking-wider text-sm transition flex items-center justify-center gap-2 shadow-lg ${
                  me?.isReady
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/25'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {me?.isReady ? 'You Are Ready (Click to Unready)' : 'Click When Ready'}
              </button>
            </div>
          </div>

          {/* Host Start Game Button */}
          <div className="space-y-2.5 pt-4 border-t border-marvel-border">
            {isHost ? (
              <>
                <button
                  type="button"
                  disabled={!room.canStart}
                  onClick={onStartGame}
                  className="w-full py-4 px-5 rounded-xl bg-marvel-red hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed font-display font-black uppercase tracking-wider text-sm flex items-center justify-center gap-2 shadow-lg shadow-marvel-red/25 disabled:shadow-none transition"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Game
                </button>
                {!room.canStart && room.startBlockReason && (
                  <p className="text-xs text-amber-400 text-center">
                    {room.startBlockReason}
                  </p>
                )}
              </>
            ) : (
              <div className="p-3.5 rounded-xl bg-marvel-dark border border-marvel-border text-center text-xs text-slate-400">
                {room.canStart
                  ? 'All players ready! Waiting for host to start...'
                  : room.startBlockReason || 'Waiting for players to get ready...'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Terminate Room Confirmation Modal */}
      {showTerminateConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-marvel-panel border border-red-500/40 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-500/15 text-red-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Terminate Game Room?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This will immediately close room <strong className="text-white">{room.code}</strong>,
                  invalidate the invitation link, wipe all room data, and disconnect every player.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowTerminateConfirm(false)}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold uppercase tracking-wider text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTerminateRoom}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold uppercase tracking-wider text-white"
              >
                Yes, Terminate Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
