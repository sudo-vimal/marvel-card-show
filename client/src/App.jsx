import React, { useState, useEffect, useCallback } from 'react';
import { socket, getSavedSession, clearSession } from './socket';
import HomePage from './pages/HomePage';
import WaitingLobby from './pages/WaitingLobby';
import GameBoard from './pages/GameBoard';

function extractInviteCodeFromUrl() {
  const match = window.location.pathname.match(/^\/join\/([A-Za-z0-9-]+)\/?$/i);
  return match ? match[1].toUpperCase() : null;
}

export default function App() {
  const [room, setRoom] = useState(null);
  const [session, setSession] = useState(null);
  const [systemBanner, setSystemBanner] = useState('');
  const [inviteCode] = useState(() => extractInviteCodeFromUrl());

  const syncSessionWithServer = useCallback(() => {
    const saved = getSavedSession();
    if (!saved?.roomCode || !saved?.playerId || !saved?.sessionToken) return;

    if (!socket.connected) {
      socket.connect();
    }

    socket.emit('room:reconnect', saved, (res) => {
      if (res?.ok) {
        setSession(saved);
        setRoom(res.room);
        if (!window.location.pathname.startsWith('/room/')) {
          window.history.replaceState({}, '', `/room/${res.room.code}`);
        }
      } else if (res?.error) {
        clearSession();
        setRoom(null);
        setSession(null);
        window.history.replaceState({}, '', '/');
      }
    });
  }, []);

  useEffect(() => {
    // 1. Initial sync on page load
    syncSessionWithServer();

    // 2. Re-sync automatically whenever Socket.IO reconnects after a mobile sleep/drop
    const onConnect = () => {
      syncSessionWithServer();
    };

    // 3. Re-sync immediately when switching back to the browser from another mobile app
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncSessionWithServer();
      }
    };

    const onWindowFocus = () => {
      syncSessionWithServer();
    };

    const onRoomState = (updatedRoom) => {
      setRoom(updatedRoom);
    };

    const onKicked = ({ reason }) => {
      clearSession();
      setRoom(null);
      setSession(null);
      setSystemBanner(reason || 'You were removed from the room.');
      window.history.replaceState({}, '', '/');
    };

    const onTerminated = ({ reason }) => {
      clearSession();
      setRoom(null);
      setSession(null);
      setSystemBanner(reason || 'The room has been terminated by the host.');
      window.history.replaceState({}, '', '/');
    };

    socket.on('connect', onConnect);
    socket.on('room:state', onRoomState);
    socket.on('room:kicked', onKicked);
    socket.on('room:terminated', onTerminated);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);

    return () => {
      socket.off('connect', onConnect);
      socket.off('room:state', onRoomState);
      socket.off('room:kicked', onKicked);
      socket.off('room:terminated', onTerminated);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [syncSessionWithServer]);

  const handleJoinedRoom = (joinedRoom, createdSession) => {
    setSystemBanner('');
    setRoom(joinedRoom);
    setSession(createdSession);
    window.history.pushState({}, '', `/room/${joinedRoom.code}`);
  };

  const handleExitToHome = () => {
    clearSession();
    setRoom(null);
    setSession(null);
    window.history.pushState({}, '', '/');
  };

  const handleStartGame = () => {
    if (!room || !session) return;
    socket.emit('game:start', {
      roomCode: room.code,
      playerId: session.playerId,
      sessionToken: session.sessionToken
    });
  };

  if (!room || !session) {
    return (
      <HomePage
        initialInviteCode={inviteCode}
        systemBanner={systemBanner}
        onClearSystemBanner={() => setSystemBanner('')}
        onJoinedRoom={handleJoinedRoom}
      />
    );
  }

  if (room.status === 'LOBBY') {
    return (
      <WaitingLobby
        room={room}
        session={session}
        onExitToHome={handleExitToHome}
        onStartGame={handleStartGame}
      />
    );
  }

  return (
    <GameBoard
      room={room}
      session={session}
      onExitToHome={handleExitToHome}
    />
  );
}
