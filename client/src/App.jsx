import React, { useState, useEffect } from 'react';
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

  useEffect(() => {
    const saved = getSavedSession();
    if (saved?.roomCode && saved?.playerId && saved?.sessionToken) {
      socket.emit('room:reconnect', saved, (res) => {
        if (res?.ok) {
          setSession(saved);
          setRoom(res.room);
          window.history.replaceState({}, '', `/room/${res.room.code}`);
        } else {
          clearSession();
          window.history.replaceState({}, '', '/');
        }
      });
    }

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

    socket.on('room:state', onRoomState);
    socket.on('room:kicked', onKicked);
    socket.on('room:terminated', onTerminated);

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('room:kicked', onKicked);
      socket.off('room:terminated', onTerminated);
    };
  }, []);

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
