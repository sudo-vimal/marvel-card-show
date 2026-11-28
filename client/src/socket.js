import { io } from 'socket.io-client';

const SESSION_KEY = 'marvel_card_show_session';

export const socket = io('/', {
  autoConnect: true,
  reconnection: true
});

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}
