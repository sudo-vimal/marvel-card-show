import React, { useState, useEffect, useRef } from 'react';
import {
  Zap,
  Send,
  Timer,
  Trophy,
  Crown,
  ArrowRight,
  OctagonAlert,
  Sparkles,
  CheckCircle2,
  XCircle,
  Home,
  Users,
  Volume2,
  VolumeX,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import { socket } from '../socket';
import { sound } from '../sound';
import MarvelCard from '../components/MarvelCard';

export default function GameBoard({ room, session, onExitToHome }) {
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [showTerminateConfirm, setShowTerminateConfirm] = useState(false);
  const [muted, setMuted] = useState(sound.muted);

  const me = room.players.find((p) => p.id === session.playerId);
  const isHost = Boolean(me?.isHost);
  const game = room.game;
  const isMyTurn = room.status === 'PLAYING' && game?.activePlayerId === session.playerId;

  // Refs to detect state transitions for one-shot Web Audio cues
  const prevTurnRef = useRef(false);
  const prevCanShowRef = useRef(false);
  const prevStatusRef = useRef(room.status);
  const prevHandCountRef = useRef(room.myHand.length);

  // 50ms UI tick for smooth countdown displays
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 50);
    return () => clearInterval(interval);
  }, []);

  // Sound trigger: When it becomes your turn
  useEffect(() => {
    if (isMyTurn && !prevTurnRef.current) {
      sound.yourTurn();
    }
    prevTurnRef.current = isMyTurn;
  }, [isMyTurn]);

  // Sound trigger: When you assemble 3 identical cards
  useEffect(() => {
    const canShow = Boolean(game?.canInitiateShow);
    if (canShow && !prevCanShowRef.current) {
      sound.threeOfAKindReady();
    }
    prevCanShowRef.current = canShow;
  }, [game?.canInitiateShow]);

  // Sound trigger: When a new card arrives in your hand
  useEffect(() => {
    if (room.myHand.length > prevHandCountRef.current && prevHandCountRef.current > 0) {
      sound.cardSelect();
    }
    prevHandCountRef.current = room.myHand.length;
  }, [room.myHand.length]);

  // Sound trigger: Phase transitions (SHOW alarm & Match Victory fanfare)
  useEffect(() => {
    if (room.status === 'SHOW' && prevStatusRef.current !== 'SHOW') {
      sound.showAlarm();
    } else if (room.status === 'FINISHED' && prevStatusRef.current !== 'FINISHED') {
      sound.victoryFanfare();
    }
    prevStatusRef.current = room.status;
  }, [room.status]);

  // Clear selected card if it is no longer in hand
  useEffect(() => {
    if (selectedCardId && !room.myHand.some((c) => c.instanceId === selectedCardId)) {
      setSelectedCardId(null);
    }
  }, [room.myHand, selectedCardId]);

  const charCounts = room.myHand.reduce((acc, c) => {
    acc[c.characterId] = (acc[c.characterId] || 0) + 1;
    return acc;
  }, {});

  const handleToggleMute = () => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
  };

  const handlePassCard = () => {
    if (!selectedCardId || !isMyTurn) return;
    setError('');
    sound.cardPass();
    socket.emit(
      'game:pass_card',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken,
        cardInstanceId: selectedCardId
      },
      (res) => {
        if (res?.error) setError(res.error);
        else setSelectedCardId(null);
      }
    );
  };

  const handlePressShow = () => {
    setError('');
    socket.emit(
      'game:show',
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

  const handleNextRound = () => {
    setError('');
    socket.emit(
      'game:next_round',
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

  const handleRematchToLobby = () => {
    setError('');
    socket.emit(
      'game:rematch',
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

  const handleTerminateRoom = () => {
    socket.emit(
      'room:terminate',
      {
        roomCode: room.code,
        playerId: session.playerId,
        sessionToken: session.sessionToken
      },
      (res) => {
        setShowTerminateConfirm(false);
        if (res?.error) {
          setError(res.error);
        } else {
          onExitToHome();
        }
      }
    );
  };

  const turnSecondsLeft = game?.turnDeadline
    ? Math.max(0, (game.turnDeadline - now) / 1000)
    : 0;

  const showSecondsLeft = game?.showData?.showDeadline
    ? Math.max(0, (game.showData.showDeadline - now) / 1000)
    : 0;

  return (
    <>
      {/* =========================================================
          VIEW A: FINAL LEADERBOARD (After all rounds complete)
         ========================================================= */}
      {room.status === 'FINISHED' && (() => {
        const topScore = room.leaderboard[0]?.score ?? 0;
        const winners = room.leaderboard.filter((p) => p.score === topScore);

        return (
          <div className="min-h-screen flex items-center justify-center px-4 py-10">
            <div className="w-full max-w-3xl bg-marvel-panel/95 border border-marvel-gold/40 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-marvel-gold/15 border border-marvel-gold/40 text-marvel-gold text-xs font-bold uppercase tracking-widest">
                  <Trophy className="w-4 h-4" />
                  Match Complete • {room.totalRounds} Rounds
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-black uppercase text-white">
                  {winners.length > 1
                    ? `Tie Champion: ${winners.map((w) => w.name).join(' & ')}`
                    : `Champion: ${winners[0]?.name}`}
                </h1>
                <p className="text-slate-400 text-sm">
                  Final Multiverse Standings ({topScore.toLocaleString()} pts)
                </p>
              </div>

              <div className="overflow-x-auto rounded-xl border border-marvel-border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-marvel-dark text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4 text-right">1st SHOWs</th>
                      <th className="py-3 px-4 text-right">Successful</th>
                      <th className="py-3 px-4 text-right">Missed</th>
                      <th className="py-3 px-4 text-right">Total Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marvel-border">
                    {room.leaderboard.map((entry) => (
                      <tr
                        key={entry.id}
                        className={
                          entry.score === topScore
                            ? 'bg-marvel-gold/10'
                            : 'bg-marvel-panel/60'
                        }
                      >
                        <td className="py-3.5 px-4 font-display font-black text-marvel-gold">
                          #{entry.rank}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-white flex items-center gap-2">
                          {entry.name}
                          {entry.score === topScore && (
                            <Crown className="w-4 h-4 text-marvel-gold" />
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right text-emerald-400 font-semibold">
                          {entry.firstShows}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-300">
                          {entry.successfulShows}
                        </td>
                        <td className="py-3.5 px-4 text-right text-red-400">
                          {entry.missedShows}
                        </td>
                        <td className="py-3.5 px-4 text-right font-display font-black text-base text-white">
                          {entry.score.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {isHost && (
                  <button
                    type="button"
                    onClick={handleRematchToLobby}
                    className="px-6 py-3.5 rounded-xl bg-marvel-gold hover:bg-yellow-400 text-black font-bold uppercase tracking-wider text-sm flex items-center gap-2 shadow-lg transition"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Play Again (Back to Lobby)
                  </button>
                )}

                <button
                  type="button"
                  onClick={onExitToHome}
                  className="px-6 py-3.5 rounded-xl bg-marvel-red hover:bg-red-600 font-bold uppercase tracking-wider text-sm flex items-center gap-2 shadow-lg shadow-marvel-red/25 transition"
                >
                  <Home className="w-4 h-4" />
                  Return to Home
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* =========================================================
          VIEW B: ROUND RESULTS SCREEN
         ========================================================= */}
      {room.status === 'ROUND_RESULTS' && game?.roundSummary && (() => {
        const summary = game.roundSummary;

        return (
          <div className="min-h-screen flex items-center justify-center px-4 py-8">
            <div className="w-full max-w-3xl bg-marvel-panel/95 border border-marvel-border rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-marvel-border pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-widest text-marvel-gold">
                    Round {summary.roundNumber} of {summary.totalRounds} Results
                  </span>
                  <h2 className="font-display text-2xl sm:text-3xl font-black text-white mt-0.5">
                    {summary.winningCharacter.name} Set ({summary.winningCharacter.points} pts)
                  </h2>
                </div>

                <div className="px-4 py-2 rounded-xl bg-marvel-dark border border-marvel-gold/35 text-right">
                  <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                    Round Base Score
                  </span>
                  <span className="font-display text-xl font-black text-marvel-gold">
                    {summary.baseScore.toLocaleString()} PTS
                  </span>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                  {error}
                </div>
              )}

              <div className="space-y-2.5">
                {summary.playerResults.map((res) => (
                  <div
                    key={res.playerId}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-xl border ${
                      res.position === 1
                        ? 'bg-marvel-gold/10 border-marvel-gold/40'
                        : res.missed
                        ? 'bg-red-950/20 border-red-500/30'
                        : 'bg-marvel-dark border-marvel-border'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-8 h-8 rounded-lg bg-black/50 flex items-center justify-center font-display font-black text-sm text-marvel-gold">
                        {res.position ? `#${res.position}` : '—'}
                      </span>
                      <div>
                        <p className="font-bold text-sm text-white flex items-center gap-2">
                          {res.playerName}
                          {res.playerId === session.playerId && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                              YOU
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-400">
                          {res.missed ? (
                            <span className="text-red-400 inline-flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5" /> Missed SHOW deadline
                            </span>
                          ) : res.position === 1 ? (
                            <span className="text-emerald-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> First SHOW initiator
                            </span>
                          ) : (
                            <span>Reacted in {(res.reactionMs / 1000).toFixed(2)}s</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-display font-black text-base text-emerald-400">
                        +{res.pointsEarned.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-400">
                        Total: <strong className="text-white">{res.cumulativeScore.toLocaleString()}</strong>
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {isHost ? (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-marvel-border">
                  <button
                    type="button"
                    onClick={() => setShowTerminateConfirm(true)}
                    className="px-4 py-3 rounded-xl bg-red-500/15 hover:bg-red-600 text-red-300 hover:text-white border border-red-500/40 text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition"
                  >
                    <OctagonAlert className="w-4 h-4" />
                    Terminate Game
                  </button>

                  <button
                    type="button"
                    onClick={handleNextRound}
                    className="px-6 py-3.5 rounded-xl bg-marvel-red hover:bg-red-600 font-display font-black uppercase tracking-wider text-sm flex items-center gap-2 shadow-lg shadow-marvel-red/25 transition"
                  >
                    Next Round ({room.currentRound + 1}/{room.totalRounds})
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-marvel-dark border border-marvel-border text-center text-xs text-slate-400">
                  Waiting for the host to start Round {room.currentRound + 1}...
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* =========================================================
          VIEW C: ACTIVE GAMEPLAY (PLAYING & SHOW COUNTDOWN)
         ========================================================= */}
      {(room.status === 'PLAYING' || room.status === 'SHOW') && (
        <div className="min-h-screen flex flex-col justify-between px-4 py-5 max-w-6xl mx-auto">
          {/* Top HUD Bar */}
          <div className="bg-marvel-panel/90 border border-marvel-border rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Room {room.code}
                </span>
                <h2 className="font-display text-lg sm:text-xl font-black text-white">
                  Round <span className="text-marvel-gold">{room.currentRound}</span> / {room.totalRounds}
                </h2>
              </div>

              <div className="h-8 w-px bg-marvel-border hidden sm:block" />

              <div className="hidden sm:block">
                <span className="block text-[10px] uppercase tracking-wider text-slate-400">
                  Your Score
                </span>
                <span className="font-display text-lg font-black text-emerald-400">
                  {(me?.score || 0).toLocaleString()} PTS
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* Active Turn / SHOW Timer Pill */}
              {room.status === 'PLAYING' && (
                <div
                  className={`px-4 py-2 rounded-xl border flex items-center gap-2.5 ${
                    isMyTurn
                      ? 'bg-marvel-gold/15 border-marvel-gold text-marvel-gold'
                      : 'bg-marvel-dark border-marvel-border text-slate-300'
                  }`}
                >
                  <Timer className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    {isMyTurn ? 'Your Turn to Pass' : `${game?.activePlayerName}'s Turn`}
                  </span>
                  <span className="font-display font-black text-base ml-1">
                    {turnSecondsLeft.toFixed(1)}s
                  </span>
                </div>
              )}

              {room.status === 'SHOW' && game?.showData && (
                <div className="px-4 py-2 rounded-xl bg-red-600/20 border border-red-500 text-red-300 flex items-center gap-2.5 animate-pulse">
                  <Zap className="w-4 h-4 text-marvel-gold shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider">
                    SHOW CALLED!
                  </span>
                  <span className="font-display font-black text-base text-white">
                    {showSecondsLeft.toFixed(1)}s
                  </span>
                </div>
              )}

              {/* Sound Mute / Unmute Toggle */}
              <button
                type="button"
                onClick={handleToggleMute}
                title={muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}
                className="p-2.5 rounded-xl bg-marvel-dark border border-marvel-border text-slate-300 hover:text-white transition"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>
            </div>
          </div>

          {/* Clockwise Player Ring */}
          <div className="my-6">
            <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 mb-3 px-1">
              <span className="flex items-center gap-1.5">
                <Users className="w-4 h-4 text-marvel-red" />
                Clockwise Pass Order
              </span>
              {game?.lastPassEvent && room.status === 'PLAYING' && (
                <span className="text-slate-300 text-xs">
                  Last pass: <strong>{game.lastPassEvent.fromPlayerName}</strong> →{' '}
                  <strong>{game.lastPassEvent.toPlayerName}</strong>
                  {game.lastPassEvent.wasAuto ? ' (Auto)' : ''}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {room.players.map((player, idx) => {
                const isTurn = room.status === 'PLAYING' && game?.activePlayerId === player.id;
                const showEntry = game?.showData?.showOrder.find(
                  (s) => s.playerId === player.id
                );

                return (
                  <div
                    key={player.id}
                    className={`p-3.5 rounded-xl border transition relative ${
                      isTurn
                        ? 'bg-marvel-gold/15 border-marvel-gold shadow-[0_0_20px_rgba(240,185,11,0.2)]'
                        : showEntry
                        ? 'bg-emerald-950/30 border-emerald-500/40'
                        : 'bg-marvel-panel/80 border-marvel-border'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                      <span className="font-mono">SEAT #{idx + 1}</span>
                      <span className="font-bold text-slate-300">
                        {player.cardCount} {player.cardCount === 1 ? 'card' : 'cards'}
                      </span>
                    </div>

                    <p className="font-bold text-sm text-white truncate">
                      {player.name}{' '}
                      {player.id === session.playerId && (
                        <span className="text-[10px] text-marvel-gold">(You)</span>
                      )}
                    </p>

                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-slate-400">{player.score.toLocaleString()} pts</span>
                      {isTurn && (
                        <span className="text-[10px] font-bold uppercase text-marvel-gold">
                          Passing...
                        </span>
                      )}
                      {showEntry && (
                        <span className="text-[10px] font-bold uppercase text-emerald-400">
                          SHOW #{showEntry.position}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SHOW Reaction Banner when SHOW is triggered */}
          {room.status === 'SHOW' && game?.showData && (
            <div className="my-4 p-6 rounded-2xl bg-gradient-to-r from-red-950/90 via-marvel-panel to-amber-950/80 border-2 border-marvel-gold shadow-2xl text-center space-y-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-marvel-gold">
                  <Sparkles className="w-4 h-4" />
                  {game.showData.initiatorName} Collected 3× {game.showData.winningCharacter.name}!
                </span>
                <h3 className="font-display text-2xl sm:text-4xl font-black text-white uppercase">
                  {game.alreadyShown
                    ? `You Locked In Position #${
                        game.showData.showOrder.find((s) => s.playerId === session.playerId)?.position
                      }!`
                    : 'HIT SHOW NOW BEFORE TIME RUNS OUT!'}
                </h3>
                <p className="text-xs text-slate-300">
                  Base Score: <strong>{game.showData.baseScore} pts</strong> •{' '}
                  {game.showData.showOrder.length} / {room.players.length} players have pressed SHOW
                </p>
              </div>

              {!game.alreadyShown && (
                <button
                  type="button"
                  onClick={handlePressShow}
                  className="mx-auto px-10 py-5 rounded-2xl bg-marvel-gold hover:bg-yellow-400 text-black font-display text-2xl sm:text-3xl font-black uppercase tracking-widest shadow-[0_0_40px_rgba(240,185,11,0.65)] transition transform active:scale-95"
                >
                  SHOW!
                </button>
              )}
            </div>
          )}

          {/* Player's Hand & Action Controls */}
          <div className="bg-marvel-panel/95 border border-marvel-border rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-white">
                  Your Hand ({room.myHand.length} Cards)
                </h3>
                <p className="text-xs text-slate-400">
                  {room.status === 'SHOW'
                    ? 'Card passing stopped for SHOW phase.'
                    : game?.canInitiateShow
                    ? 'You have 3 identical Marvel characters! Press SHOW immediately!'
                    : isMyTurn
                    ? 'Select 1 card to pass clockwise before the 10s timer hits 0.'
                    : `Waiting for ${game?.activePlayerName} to pass clockwise...`}
                </p>
              </div>

              <div className="flex items-center gap-3">
                {room.status === 'PLAYING' && game?.canInitiateShow && (
                  <button
                    type="button"
                    onClick={handlePressShow}
                    className="px-7 py-3.5 rounded-xl bg-marvel-gold hover:bg-yellow-400 text-black font-display text-lg font-black uppercase tracking-widest shadow-[0_0_30px_rgba(240,185,11,0.55)] animate-bounce transition"
                  >
                    SHOW!
                  </button>
                )}

                {room.status === 'PLAYING' && isMyTurn && (
                  <button
                    type="button"
                    disabled={!selectedCardId}
                    onClick={handlePassCard}
                    className="px-5 py-3.5 rounded-xl bg-marvel-red hover:bg-red-600 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-marvel-red/25 transition"
                  >
                    <Send className="w-4 h-4" />
                    Pass Clockwise
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 pt-2">
              {room.myHand.map((card) => (
                <MarvelCard
                  key={card.instanceId}
                  card={card}
                  selected={selectedCardId === card.instanceId}
                  disabled={!isMyTurn}
                  isMatchingSet={(charCounts[card.characterId] || 0) >= 3}
                  onClick={() => {
                    if (!isMyTurn) return;
                    sound.cardSelect();
                    setSelectedCardId((prev) =>
                      prev === card.instanceId ? null : card.instanceId
                    );
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          GLOBAL TERMINATE CONFIRMATION MODAL (Works across all views)
         ========================================================= */}
      {showTerminateConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-marvel-panel border border-red-500/40 rounded-2xl p-6 shadow-2xl space-y-5">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-red-500/15 text-red-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Terminate Match?
                </h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  This will immediately close room <strong className="text-white">{room.code}</strong>,
                  invalidate the invitation link, wipe all scores and active game state, and return all players to the home screen.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-3">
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
                Yes, Terminate Match
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
