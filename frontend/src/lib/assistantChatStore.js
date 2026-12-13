/**
 * Per-user assistant chat history (localStorage).
 * Keyed by admin user id/email so shared browsers keep sessions separate.
 */

const STORE_PREFIX = "opcerp.assistantChat.v1.";
const MAX_SESSIONS = 30;
const MAX_MESSAGES = 80;

export function getAssistantUserKey() {
  try {
    const raw = localStorage.getItem("adminUser");
    if (!raw) return "anonymous";
    const u = JSON.parse(raw);
    if (u?.id != null) return `u${u.id}`;
    if (u?.email) return `e${String(u.email).toLowerCase()}`;
  } catch {
    /* ignore */
  }
  return "anonymous";
}

function storageKey(userKey = getAssistantUserKey()) {
  return `${STORE_PREFIX}${userKey}`;
}

function emptyStore() {
  return { sessions: [], currentId: null };
}

export function loadAssistantStore(userKey = getAssistantUserKey()) {
  try {
    const raw = localStorage.getItem(storageKey(userKey));
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.sessions)) return emptyStore();
    return {
      sessions: parsed.sessions,
      currentId: parsed.currentId || parsed.sessions[0]?.id || null,
    };
  } catch {
    return emptyStore();
  }
}

function saveAssistantStore(store, userKey = getAssistantUserKey()) {
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(store));
  } catch (err) {
    console.warn("assistant chat save failed", err);
  }
}

function newId() {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getCurrentSession(store) {
  if (!store?.sessions?.length) return null;
  return (
    store.sessions.find((s) => s.id === store.currentId) || store.sessions[0]
  );
}

export function ensureCurrentSession(userKey = getAssistantUserKey()) {
  const store = loadAssistantStore(userKey);
  let session = getCurrentSession(store);
  if (session) return { store, session };

  session = {
    id: newId(),
    title: "",
    updatedAt: Date.now(),
    messages: [],
  };
  store.sessions = [session, ...store.sessions].slice(0, MAX_SESSIONS);
  store.currentId = session.id;
  saveAssistantStore(store, userKey);
  return { store, session };
}

export function listAssistantSessions(userKey = getAssistantUserKey()) {
  return loadAssistantStore(userKey).sessions;
}

export function switchAssistantSession(sessionId, userKey = getAssistantUserKey()) {
  const store = loadAssistantStore(userKey);
  if (!store.sessions.some((s) => s.id === sessionId)) return getCurrentSession(store);
  store.currentId = sessionId;
  saveAssistantStore(store, userKey);
  return getCurrentSession(store);
}

export function startNewAssistantSession(userKey = getAssistantUserKey()) {
  const store = loadAssistantStore(userKey);
  const session = {
    id: newId(),
    title: "",
    updatedAt: Date.now(),
    messages: [],
  };
  store.sessions = [session, ...store.sessions].slice(0, MAX_SESSIONS);
  store.currentId = session.id;
  saveAssistantStore(store, userKey);
  return session;
}

/**
 * Append a message to the current session.
 * @param {{ role: "user"|"assistant", text: string, kind?: string, payload?: any }} msg
 */
export function appendAssistantMessage(msg, userKey = getAssistantUserKey()) {
  const { store, session } = ensureCurrentSession(userKey);
  const entry = {
    id: newId(),
    role: msg.role,
    text: msg.text || "",
    kind: msg.kind || null,
    payload: msg.payload ?? null,
    at: Date.now(),
  };
  session.messages = [...session.messages, entry].slice(-MAX_MESSAGES);
  session.updatedAt = entry.at;
  if (!session.title && msg.role === "user" && msg.text) {
    session.title = String(msg.text).trim().slice(0, 40);
  }
  // Keep current session at front
  store.sessions = [
    session,
    ...store.sessions.filter((s) => s.id !== session.id),
  ].slice(0, MAX_SESSIONS);
  store.currentId = session.id;
  saveAssistantStore(store, userKey);
  return entry;
}

export function deleteAssistantSession(sessionId, userKey = getAssistantUserKey()) {
  const store = loadAssistantStore(userKey);
  store.sessions = store.sessions.filter((s) => s.id !== sessionId);
  if (store.currentId === sessionId) {
    store.currentId = store.sessions[0]?.id || null;
  }
  saveAssistantStore(store, userKey);
  return getCurrentSession(store);
}

export function clearAllAssistantHistory(userKey = getAssistantUserKey()) {
  saveAssistantStore(emptyStore(), userKey);
}
