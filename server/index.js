import express from 'express';
// Add import at top of server/index.js:
import {
  startNewGame,
  passCard,
  triggerShow,
  advanceToNextRound,
  resetToLobby
} from './gameEngine.js';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import cors from 'cors';
import {
  createRoom,
  joinRoom,
  reconnectPlayer,
  togglePlayerReady,
  updateTotalRounds,
  kickPlayer,
  leaveLobby,
  terminateRoom,
  getRoom,
  handleDisconnect,
  serializeRoomForClient
} from './roomManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*'
  },
  pingInterval: 10000,
  pingTimeout: 20000
});

app.use(cors());
app.use(express.json());

// Validate whether an invite link / room code is active before joining
app.get('/api/rooms/:code', (req, res) => {
  const room = getRoom(req.params.code);
  if (!room) {
    return res.status(404).json({ exists: false, error: 'Room not found or has been terminated.' });
  }
  if (room.status !== 'LOBBY') {
    return res.status(403).json({ exists: false, error: 'Game in this room has already started.' });
  }
  return res.json({
    exists: true,
    code: room.code,
    status: room.status,
    playerCount: room.players.length,
    maxPlayers: 10
  });
});

function broadcastRoomState(room) {
  for (const player of room.players) {
    if (player.socketId) {
      io.to(player.socketId).emit(
        'room:state',
        serializeRoomForClient(room, player.id)
      );
    }
  }
}

io.on('connection', (socket) => {
  socket.on('room:create', ({ playerName }, callback) => {
    const result = createRoom({ hostName: playerName, socketId: socket.id });
    if (result.error) {
      return callback?.({ error: result.error });
    }
    socket.join(result.room.code);
    callback?.({ ok: true, room: result.room, session: result.session });
  });

socket.on('game:rematch', ({ roomCode, playerId, sessionToken }, callback) => {
    const room = getRoom(roomCode);
    const result = resetToLobby(
      { room, hostId: playerId, sessionToken },
      broadcastRoomState
    );
    if (result?.error) return callback?.({ error: result.error });
    callback?.({ ok: true });
  });

socket.on('game:start', ({ roomCode, playerId, sessionToken }, callback) => {
    const room = getRoom(roomCode);
    const result = startNewGame(
      { room, hostId: playerId, sessionToken },
      broadcastRoomState
    );
    if (result?.error) return callback?.({ error: result.error });
    callback?.({ ok: true });
  });

  socket.on('game:pass_card', ({ roomCode, playerId, sessionToken, cardInstanceId }, callback) => {
    const room = getRoom(roomCode);
    const result = passCard(
      { room, playerId, sessionToken, cardInstanceId },
      broadcastRoomState
    );
    if (result?.error) return callback?.({ error: result.error });
    callback?.({ ok: true });
  });

  socket.on('game:show', ({ roomCode, playerId, sessionToken }, callback) => {
    const room = getRoom(roomCode);
    const result = triggerShow(
      { room, playerId, sessionToken },
      broadcastRoomState
    );
    if (result?.error) return callback?.({ error: result.error });
    callback?.({ ok: true });
  });

  socket.on('game:next_round', ({ roomCode, playerId, sessionToken }, callback) => {
    const room = getRoom(roomCode);
    const result = advanceToNextRound(
      { room, hostId: playerId, sessionToken },
      broadcastRoomState
    );
    if (result?.error) return callback?.({ error: result.error });
    callback?.({ ok: true });
  });

  socket.on('room:join', ({ roomCode, playerName }, callback) => {
    const result = joinRoom({
      rawCode: roomCode,
      playerName,
      socketId: socket.id
    });
    if (result.error) {
      return callback?.({ error: result.error });
    }
    socket.join(result.room.code);
    const room = getRoom(result.room.code);
    broadcastRoomState(room);
    io.to(room.code).emit('lobby:notice', {
      type: 'join',
      message: `${result.session.playerName} joined the lobby.`
    });
    callback?.({ ok: true, room: result.room, session: result.session });
  });

  socket.on('room:reconnect', ({ roomCode, playerId, sessionToken }, callback) => {
    const result = reconnectPlayer({
      rawCode: roomCode,
      playerId,
      sessionToken,
      socketId: socket.id
    });
    if (result.error) {
      return callback?.({ error: result.error });
    }
    socket.join(result.room.code);
    const room = getRoom(result.room.code);
    broadcastRoomState(room);
    callback?.({ ok: true, room: result.room });
  });

  socket.on('lobby:toggle_ready', ({ roomCode, playerId, sessionToken }, callback) => {
    const result = togglePlayerReady({ roomCode, playerId, sessionToken });
    if (result.error) return callback?.({ error: result.error });
    broadcastRoomState(result.room);
    callback?.({ ok: true });
  });

  socket.on('lobby:set_rounds', ({ roomCode, playerId, sessionToken, totalRounds }, callback) => {
    const result = updateTotalRounds({ roomCode, playerId, sessionToken, totalRounds });
    if (result.error) return callback?.({ error: result.error });
    broadcastRoomState(result.room);
    callback?.({ ok: true });
  });

  socket.on('lobby:kick_player', ({ roomCode, playerId, sessionToken, targetPlayerId }, callback) => {
    const result = kickPlayer({
      roomCode,
      hostId: playerId,
      sessionToken,
      targetPlayerId
    });
    if (result.error) return callback?.({ error: result.error });

    // Notify & disconnect kicked player from the Socket.IO room
    if (result.removedPlayer.socketId) {
      const targetSocket = io.sockets.sockets.get(result.removedPlayer.socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', {
          reason: 'You were removed from the waiting lobby by the host.'
        });
        targetSocket.leave(result.room.code);
      }
    }

    broadcastRoomState(result.room);
    io.to(result.room.code).emit('lobby:notice', {
      type: 'kick',
      message: `${result.removedPlayer.name} was removed by the host.`
    });
    callback?.({ ok: true });
  });

  socket.on('lobby:leave', ({ roomCode, playerId, sessionToken }, callback) => {
    const result = leaveLobby({ roomCode, playerId, sessionToken });
    if (result.error) return callback?.({ error: result.error });

    socket.leave(result.room.code);
    broadcastRoomState(result.room);
    io.to(result.room.code).emit('lobby:notice', {
      type: 'leave',
      message: `${result.leftPlayerName} left the lobby.`
    });
    callback?.({ ok: true });
  });

  socket.on('room:terminate', ({ roomCode, playerId, sessionToken }, callback) => {
    const result = terminateRoom({
      roomCode,
      hostId: playerId,
      sessionToken
    });
    if (result.error) return callback?.({ error: result.error });

    // Broadcast termination to all sockets in the room and clean up
    io.to(result.roomCode).emit('room:terminated', {
      roomCode: result.roomCode,
      reason: 'The host has terminated this game room.'
    });
    io.in(result.roomCode).socketsLeave(result.roomCode);

    callback?.({ ok: true });
  });

  socket.on('disconnect', () => {
    const room = handleDisconnect(socket.id);
    if (room) {
      broadcastRoomState(room);
    }
  });
});

// Serve built React frontend in production
if (process.env.NODE_ENV === 'production') {
  const clientDistPath = path.join(__dirname, '../client/dist');
  app.use(express.static(clientDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Marvel Card Show server running on port ${PORT}`);
});
