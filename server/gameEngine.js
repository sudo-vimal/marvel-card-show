import crypto from 'crypto';
import { MARVEL_CHARACTERS } from './characters.js';
import { validateCanStartGame } from './roomManager.js';

function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function findThreeOfAKind(hand = []) {
  const counts = new Map();
  for (const card of hand) {
    const next = (counts.get(card.characterId) || 0) + 1;
    counts.set(card.characterId, next);
    if (next === 3) {
      return card;
    }
  }
  return null;
}

function dealValidHands(playerCount) {
  const selectedCharacters = shuffleArray(MARVEL_CHARACTERS).slice(0, playerCount);

  const baseDeck = [];
  for (const char of selectedCharacters) {
    for (let copy = 1; copy <= 3; copy++) {
      baseDeck.push({
        instanceId: crypto.randomUUID(),
        characterId: char.id,
        name: char.name,
        points: char.points,
        primaryColor: char.primaryColor,
        secondaryColor: char.secondaryColor,
        badge: char.badge,
        image: char.image
      });
    }
  }

  // Shuffle and deal 3 cards per player until NO player starts with 3 identical cards
  let hands;
  let attempts = 0;
  do {
    attempts++;
    const shuffled = shuffleArray(baseDeck);
    hands = [];
    for (let i = 0; i < playerCount; i++) {
      hands.push(shuffled.slice(i * 3, i * 3 + 3));
    }
  } while (hands.some((hand) => findThreeOfAKind(hand) !== null) && attempts < 200);

  return { selectedCharacters, hands };
}

function clearRoomTimers(room) {
  if (room.timers?.turnTimer) {
    clearTimeout(room.timers.turnTimer);
    room.timers.turnTimer = null;
  }
  if (room.timers?.showTimer) {
    clearTimeout(room.timers.showTimer);
    room.timers.showTimer = null;
  }
}

export function startRound(room, onStateChange) {
  clearRoomTimers(room);

  room.currentRound += 1;
  room.status = 'PLAYING';

  const playerCount = room.players.length;
  const { selectedCharacters, hands } = dealValidHands(playerCount);

  room.players.forEach((player, idx) => {
    player.hand = hands[idx];
  });

  // Rotate starting player fairly each round
  const startingTurnIndex = (room.currentRound - 1) % playerCount;
  const TURN_DURATION_MS = 10_000;

  room.gameState = {
    selectedCharacters: selectedCharacters.map((c) => ({
      id: c.id,
      name: c.name,
      points: c.points,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      badge: c.badge,
      image: c.image
    })),
    activeTurnIndex: startingTurnIndex,
    turnDurationMs: TURN_DURATION_MS,
    turnDeadline: Date.now() + TURN_DURATION_MS,
    lastPassEvent: null,
    showData: null,
    roundSummary: null
  };

  scheduleTurnTimeout(room, onStateChange);
  onStateChange(room);
}

function scheduleTurnTimeout(room, onStateChange) {
  if (room.timers.turnTimer) clearTimeout(room.timers.turnTimer);

  room.timers.turnTimer = setTimeout(() => {
    if (room.status !== 'PLAYING' || !room.gameState) return;
    const activePlayer = room.players[room.gameState.activeTurnIndex];
    if (!activePlayer || activePlayer.hand.length === 0) return;

    // Auto-select a random card from active player's hand
    const randomCard =
      activePlayer.hand[Math.floor(Math.random() * activePlayer.hand.length)];

    executeCardPass(room, activePlayer.id, randomCard.instanceId, true, onStateChange);
  }, room.gameState.turnDurationMs);
}

export function passCard({ room, playerId, sessionToken, cardInstanceId }, onStateChange) {
  if (!room || room.status !== 'PLAYING' || !room.gameState) {
    return { error: 'Game is not currently in card-passing phase.' };
  }

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return { error: 'Unauthorized player session.' };

  const activePlayer = room.players[room.gameState.activeTurnIndex];
  if (!activePlayer || activePlayer.id !== player.id) {
    return { error: 'It is not your turn to pass a card.' };
  }

  const cardExists = player.hand.some((c) => c.instanceId === cardInstanceId);
  if (!cardExists) {
    return { error: 'Selected card is not in your hand.' };
  }

  executeCardPass(room, player.id, cardInstanceId, false, onStateChange);
  return { ok: true };
}

function executeCardPass(room, fromPlayerId, cardInstanceId, wasAuto, onStateChange) {
  if (room.status !== 'PLAYING' || !room.gameState) return;

  const fromIndex = room.players.findIndex((p) => p.id === fromPlayerId);
  if (fromIndex === -1 || fromIndex !== room.gameState.activeTurnIndex) return;

  const fromPlayer = room.players[fromIndex];
  const cardIndex = fromPlayer.hand.findIndex((c) => c.instanceId === cardInstanceId);
  if (cardIndex === -1) return;

  // Remove card from sender and give to next player clockwise
  const [passedCard] = fromPlayer.hand.splice(cardIndex, 1);
  const toIndex = (fromIndex + 1) % room.players.length;
  const toPlayer = room.players[toIndex];
  toPlayer.hand.push(passedCard);

  const TURN_DURATION_MS = 10_000;
  room.gameState.activeTurnIndex = toIndex;
  room.gameState.turnDeadline = Date.now() + TURN_DURATION_MS;
  room.gameState.lastPassEvent = {
    id: crypto.randomUUID(),
    fromPlayerId: fromPlayer.id,
    fromPlayerName: fromPlayer.name,
    toPlayerId: toPlayer.id,
    toPlayerName: toPlayer.name,
    wasAuto,
    timestamp: Date.now()
  };

  scheduleTurnTimeout(room, onStateChange);
  onStateChange(room);
}

export function triggerShow({ room, playerId, sessionToken }, onStateChange) {
  if (!room || !room.gameState) {
    return { error: 'No active game found.' };
  }

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return { error: 'Unauthorized player session.' };

  // Case 1: First player initiating SHOW during PLAYING phase
  if (room.status === 'PLAYING') {
    const matchingCard = findThreeOfAKind(player.hand);
    if (!matchingCard) {
      return { error: 'You need three identical Marvel cards to initiate SHOW!' };
    }

    // Stop card passing & turn timer immediately
    if (room.timers.turnTimer) {
      clearTimeout(room.timers.turnTimer);
      room.timers.turnTimer = null;
    }

    const baseScore = Math.round(matchingCard.points * 200);
    const showDurationMs = room.players.length * 1000; // N seconds = number of players
    const now = Date.now();

    room.status = 'SHOW';
    room.gameState.showData = {
      initiatorId: player.id,
      initiatorName: player.name,
      winningCharacter: {
        id: matchingCard.characterId,
        name: matchingCard.name,
        points: matchingCard.points,
        primaryColor: matchingCard.primaryColor,
        secondaryColor: matchingCard.secondaryColor,
        badge: matchingCard.badge,
        image: matchingCard.image
      },
      baseScore,
      showDurationMs,
      showDeadline: now + showDurationMs,
      showOrder: [
        {
          playerId: player.id,
          playerName: player.name,
          position: 1,
          timestamp: now,
          reactionMs: 0
        }
      ]
    };

    room.timers.showTimer = setTimeout(() => {
      finalizeRound(room, onStateChange);
    }, showDurationMs);

    onStateChange(room);
    return { ok: true };
  }

  // Case 2: Remaining players reacting during SHOW countdown
  if (room.status === 'SHOW' && room.gameState.showData) {
    const showData = room.gameState.showData;

    if (Date.now() > showData.showDeadline) {
      return { error: 'SHOW countdown has already expired!' };
    }

    const alreadyPressed = showData.showOrder.some((entry) => entry.playerId === player.id);
    if (alreadyPressed) {
      return { error: 'You have already pressed SHOW!' };
    }

    const now = Date.now();
    const firstTimestamp = showData.showOrder[0].timestamp;
    const position = showData.showOrder.length + 1;

    showData.showOrder.push({
      playerId: player.id,
      playerName: player.name,
      position,
      timestamp: now,
      reactionMs: Math.max(0, now - firstTimestamp)
    });

    // If every single player has pressed SHOW before the timer ends, wrap up immediately!
    if (showData.showOrder.length >= room.players.length) {
      finalizeRound(room, onStateChange);
    } else {
      onStateChange(room);
    }

    return { ok: true };
  }

  return { error: 'Cannot press SHOW right now.' };
}

function finalizeRound(room, onStateChange) {
  if (room.status !== 'SHOW' || !room.gameState?.showData) return;

  clearRoomTimers(room);

  const { winningCharacter, baseScore, showOrder } = room.gameState.showData;
  const orderMap = new Map(showOrder.map((entry) => [entry.playerId, entry]));

  const playerResults = room.players.map((player) => {
    const entry = orderMap.get(player.id);
    if (entry) {
      const earned = Math.max(0, baseScore - (entry.position - 1) * 100);
      player.score += earned;
      player.successfulShows += 1;
      if (entry.position === 1) {
        player.firstShows += 1;
      }

      return {
        playerId: player.id,
        playerName: player.name,
        position: entry.position,
        reactionMs: entry.reactionMs,
        pointsEarned: earned,
        cumulativeScore: player.score,
        missed: false
      };
    } else {
      player.missedShows += 1;
      return {
        playerId: player.id,
        playerName: player.name,
        position: null,
        reactionMs: null,
        pointsEarned: 0,
        cumulativeScore: player.score,
        missed: true
      };
    }
  });

  // Sort results by SHOW position first, then missed players
  playerResults.sort((a, b) => {
    if (a.position !== null && b.position !== null) return a.position - b.position;
    if (a.position !== null) return -1;
    if (b.position !== null) return 1;
    return b.cumulativeScore - a.cumulativeScore;
  });

  room.gameState.roundSummary = {
    roundNumber: room.currentRound,
    totalRounds: room.totalRounds,
    winningCharacter,
    baseScore,
    playerResults
  };

  // Check if final round was just completed
  if (room.currentRound >= room.totalRounds) {
    room.status = 'FINISHED';
  } else {
    room.status = 'ROUND_RESULTS';
  }

  onStateChange(room);
}

export function startNewGame({ room, hostId, sessionToken }, onStateChange) {
  if (!room) return { error: 'Room not found.' };
  const host = room.players.find(
    (p) => p.id === hostId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) return { error: 'Only the host can start the game.' };

  const check = validateCanStartGame(room);
  if (!check.valid) return { error: check.reason };

  room.currentRound = 0;
  room.players.forEach((p) => {
    p.score = 0;
    p.firstShows = 0;
    p.successfulShows = 0;
    p.missedShows = 0;
    p.hand = [];
  });

  startRound(room, onStateChange);
  return { ok: true };
}

export function advanceToNextRound({ room, hostId, sessionToken }, onStateChange) {
  if (!room) return { error: 'Room not found.' };
  if (room.status !== 'ROUND_RESULTS') {
    return { error: 'Current round is not finished yet.' };
  }
  const host = room.players.find(
    (p) => p.id === hostId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) return { error: 'Only the host can start the next round.' };

  if (room.currentRound >= room.totalRounds) {
    room.status = 'FINISHED';
    onStateChange(room);
    return { ok: true };
  }

  startRound(room, onStateChange);
  return { ok: true };
}

export function resetToLobby({ room, hostId, sessionToken }, onStateChange) {
  if (!room) return { error: 'Room not found.' };
  const host = room.players.find(
    (p) => p.id === hostId && p.sessionToken === sessionToken && p.isHost
  );
  if (!host) return { error: 'Only the host can start a rematch.' };

  clearRoomTimers(room);
  room.status = 'LOBBY';
  room.currentRound = 0;
  room.gameState = null;
  room.players.forEach((p) => {
    p.isReady = false;
    p.score = 0;
    p.firstShows = 0;
    p.successfulShows = 0;
    p.missedShows = 0;
    p.hand = [];
  });

  onStateChange(room);
  return { ok: true };
}
