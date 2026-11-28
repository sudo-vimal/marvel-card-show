import crypto from 'crypto';
// Add at top of server/roomManager.js:
import { findThreeOfAKind } from './gameEngine.js';
const rooms = new Map();
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes O, 0, I, 1

function generateRoomCode() {
  let code;
  do {
    let suffix = '';
    for (let i = 0; i < 4; i++) {
      suffix += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
    code = `MARVEL-${suffix}`;
  } while (rooms.has(code));
  return code;
}

function generateSessionToken() {
  return crypto.randomBytes(16).toString('hex');
}

export function normalizeRoomCode(rawCode = '') {
  const cleaned = String(rawCode).trim().toUpperCase();
  if (!cleaned) return '';
  return cleaned.startsWith('MARVEL-') ? cleaned : `MARVEL-${cleaned}`;
}

export function createRoom({ hostName, socketId }) {
  const cleanName = String(hostName || '').trim().slice(0, 20);
  if (!cleanName) {
    return { error: 'Player name is required.' };
  }

  const roomCode = generateRoomCode();
  const playerId = crypto.randomUUID();
  const sessionToken = generateSessionToken();

  const hostPlayer = {
    id: playerId,
    sessionToken,
    socketId,
    name: cleanName,
    isHost: true,
    isReady: false,
    connected: true,
    score: 0,
    firstShows: 0,
    successfulShows: 0,
    missedShows: 0,
    hand: []
  };

  const room = {
    code: roomCode,
    status: 'LOBBY', // LOBBY | PLAYING | SHOW | ROUND_RESULTS | FINISHED | TERMINATED
    hostId: playerId,
    totalRounds: 5,
    currentRound: 0,
    players: [hostPlayer],
    gameState: null,
    timers: {
      turnTimer: null,
      showTimer: null
    },
    createdAt: Date.now()
  };

  rooms.set(roomCode, room);

  return {
    room: serializeRoomForClient(room, playerId),
    session: {
      roomCode,
      playerId,
      sessionToken,
      playerName: cleanName
    }
  };
}

export function joinRoom({ rawCode, playerName, socketId }) {
  const roomCode = normalizeRoomCode(rawCode);
  const cleanName = String(playerName || '').trim().slice(0, 20);

  if (!roomCode) return { error: 'Room code is required.' };
  if (!cleanName) return { error: 'Player name is required.' };

  const room = rooms.get(roomCode);
  if (!room || room.status === 'TERMINATED') {
    return { error: 'Room not found or has been terminated.' };
  }
  if (room.status !== 'LOBBY') {
    return { error: 'Game has already started in this room.' };
  }
  if (room.players.length >= 10) {
    return { error: 'Room is full (maximum 10 players).' };
  }
  const duplicateName = room.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicateName) {
    return { error: 'That name is already taken in this room.' };
  }

  const playerId = crypto.randomUUID();
  const sessionToken = generateSessionToken();

  const player = {
    id: playerId,
    sessionToken,
    socketId,
    name: cleanName,
    isHost: false,
    isReady: false,
    connected: true,
    score: 0,
    firstShows: 0,
    successfulShows: 0,
    missedShows: 0,
    hand: []
  };

  room.players.push(player);

  return {
    room: serializeRoomForClient(room, playerId),
    session: {
      roomCode,
      playerId,
      sessionToken,
      playerName: cleanName
    }
  };
}

export function reconnectPlayer({ rawCode, playerId, sessionToken, socketId }) {
  const roomCode = normalizeRoomCode(rawCode);
  const room = rooms.get(roomCode);

  if (!room || room.status === 'TERMINATED') {
    return { error: 'Room no longer exists or has been terminated.' };
  }

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) {
    return { error: 'Invalid session or you were removed from the room.' };
  }

  player.socketId = socketId;
  player.connected = true;

  return {
    room: serializeRoomForClient(room, player.id),
    player
  };
}

export function togglePlayerReady({ roomCode, playerId, sessionToken }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'LOBBY') return { error: 'Cannot change readiness after game starts.' };

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return { error: 'Unauthorized player session.' };

  player.isReady = !player.isReady;
  return { ok: true, room };
}

export function updateTotalRounds({ roomCode, playerId, sessionToken, totalRounds }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'LOBBY') return { error: 'Cannot change rounds after game starts.' };

  const host = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) return { error: 'Only the host can configure rounds.' };

  const parsed = Number(totalRounds);
  if (!Number.isInteger(parsed) || parsed < 5 || parsed > 50) {
    return { error: 'Rounds must be between 5 and 50.' };
  }

  room.totalRounds = parsed;
  return { ok: true, room };
}

export function kickPlayer({ roomCode, hostId, sessionToken, targetPlayerId }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'LOBBY') return { error: 'Players can only be removed in the lobby.' };

  const host = room.players.find(
    (p) => p.id === hostId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) return { error: 'Only the host can remove players.' };

  if (targetPlayerId === hostId) {
    return { error: 'Host cannot kick themselves. Use Terminate Game instead.' };
  }

  const targetIndex = room.players.findIndex((p) => p.id === targetPlayerId);
  if (targetIndex === -1) {
    return { error: 'Player not found in lobby.' };
  }

  const [removedPlayer] = room.players.splice(targetIndex, 1);
  // Invalidate their session token immediately
  removedPlayer.sessionToken = null;

  return { ok: true, room, removedPlayer };
}

export function leaveLobby({ roomCode, playerId, sessionToken }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'LOBBY') {
    return { error: 'Cannot leave mid-game.' };
  }

  const index = room.players.findIndex(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (index === -1) return { error: 'Player not found.' };

  const player = room.players[index];
  if (player.isHost) {
    return { error: 'Host must use Terminate Game to close the room.' };
  }

  room.players.splice(index, 1);
  return { ok: true, room, leftPlayerName: player.name };
}

export function terminateRoom({ roomCode, hostId, sessionToken }) {
  const room = getRoom(roomCode);
  if (!room) return { error: 'Room not found or already terminated.' };

  const host = room.players.find(
    (p) => p.id === hostId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) {
    return { error: 'Only the room host can terminate this game.' };
  }

  // Clear any active timers
  if (room.timers?.turnTimer) clearTimeout(room.timers.turnTimer);
  if (room.timers?.showTimer) clearTimeout(room.timers.showTimer);

  room.status = 'TERMINATED';
  const affectedSockets = room.players
    .map((p) => p.socketId)
    .filter(Boolean);

  // Wipe player data, hands, tokens, and delete room from memory
  room.players = [];
  room.gameState = null;
  rooms.delete(room.code);

  return { ok: true, roomCode: room.code, affectedSockets };
}

export function validateCanStartGame(room) {
  if (!room || room.status !== 'LOBBY') {
    return { valid: false, reason: 'Room is not in lobby state.' };
  }
  if (room.players.length < 4) {
    return { valid: false, reason: 'At least 4 players are required to start.' };
  }
  if (room.players.length > 10) {
    return { valid: false, reason: 'Maximum 10 players allowed.' };
  }
  const allReady = room.players.every((p) => p.isReady);
  if (!allReady) {
    return { valid: false, reason: 'All players (including the host) must be READY.' };
  }
  if (!Number.isInteger(room.totalRounds) || room.totalRounds < 5 || room.totalRounds > 50) {
    return { valid: false, reason: 'Total rounds must be between 5 and 50.' };
  }
  return { valid: true };
}

export function getRoom(rawCode) {
  const roomCode = normalizeRoomCode(rawCode);
  const room = rooms.get(roomCode);
  if (!room || room.status === 'TERMINATED') return null;
  return room;
}

export function handleDisconnect(socketId) {
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.socketId === socketId);
    if (player) {
      player.connected = false;
      return room;
    }
  }
  return null;
}

export function serializeRoomForClient(room, viewerPlayerId) {
  const startCheck = validateCanStartGame(room);
  const viewer = room.players.find((p) => p.id === viewerPlayerId);
  const myHand = viewer?.hand || [];
  const hasThreeMatch = findThreeOfAKind(myHand) !== null;

  let gameView = null;
  if (room.gameState) {
    const activePlayer = room.players[room.gameState.activeTurnIndex];
    const showData = room.gameState.showData;
    const alreadyShown = showData
      ? showData.showOrder.some((entry) => entry.playerId === viewerPlayerId)
      : false;

    gameView = {
      selectedCharacters: room.gameState.selectedCharacters,
      activePlayerId: activePlayer?.id || null,
      activePlayerName: activePlayer?.name || null,
      turnDurationMs: room.gameState.turnDurationMs,
      turnDeadline: room.gameState.turnDeadline,
      lastPassEvent: room.gameState.lastPassEvent,
      canInitiateShow: room.status === 'PLAYING' && hasThreeMatch,
      canReactShow: room.status === 'SHOW' && !alreadyShown,
      alreadyShown,
      showData,
      roundSummary: room.gameState.roundSummary
    };
  }

  // Final leaderboard sorted by cumulative score desc, then firstShows desc
  const leaderboard = [...room.players]
    .sort((a, b) => b.score - a.score || b.firstShows - a.firstShows || b.successfulShows - a.successfulShows)
    .map((p, index) => ({
      rank: index + 1,
      id: p.id,
      name: p.name,
      score: p.score,
      firstShows: p.firstShows,
      successfulShows: p.successfulShows,
      missedShows: p.missedShows
    }));

  return {
    code: room.code,
    status: room.status,
    hostId: room.hostId,
    totalRounds: room.totalRounds,
    currentRound: room.currentRound,
    canStart: startCheck.valid,
    startBlockReason: startCheck.reason || null,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      isReady: p.isReady,
      connected: p.connected,
      score: p.score,
      cardCount: p.hand.length
    })),
    myHand,
    game: gameView,
    leaderboard
  };
}
