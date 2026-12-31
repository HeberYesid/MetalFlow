import { api, type Row, type Store } from "../api.ts";
import { seedDemo } from "./seed.ts";

const key = "metalflow:demo:v1";
type Snapshot = { generation: string; rows: Row[] };

export function resetDemo(
  empty: boolean,
  storage = window.sessionStorage,
): void {
  saveSnapshot(storage, {
    generation: crypto.randomUUID(),
    rows: empty ? [] : seedDemo(),
  });
}

function saveSnapshot(storage: Storage, snapshot: Snapshot) {
  storage.setItem(key, JSON.stringify(snapshot));
}

function readSnapshot(storage: Storage): Snapshot {
  const value = storage.getItem(key);
  if (value !== null) return JSON.parse(value) as Snapshot;
  const snapshot = { generation: crypto.randomUUID(), rows: seedDemo() };
  saveSnapshot(storage, snapshot);
  return snapshot;
}

export function sessionStore(storage: Storage): Store {
  const { generation } = readSnapshot(storage);
  return {
    async read() {
      const snapshot = readSnapshot(storage);
      return snapshot.generation === generation ? snapshot.rows : [];
    },
    async insert(row) {
      const snapshot = readSnapshot(storage);
      if (
        snapshot.generation !== generation ||
        row.revision !== snapshot.rows.length + 1 ||
        snapshot.rows.some((existing) => existing.request_id === row.request_id)
      )
        throw Error("Revisión en conflicto");
      snapshot.rows.push(row);
      saveSnapshot(storage, snapshot);
    },
  };
}

export async function demoFetch(
  path: string,
  init?: RequestInit,
): Promise<Response> {
  if (import.meta.env.MODE === "localdb") return fetch(path, init);

  const origin = window.location.origin;
  const url = new URL(path, origin);
  if (url.origin !== origin || !url.pathname.startsWith("/api/")) {
    throw Error("Ruta desconocida");
  }
  const request = new Request(url, init);
  // Browsers control Origin on network requests. Supply it at the in-process API boundary.
  const headers = new Headers(request.headers);
  headers.set("Origin", origin);
  return api(
    {
      url: request.url,
      method: request.method,
      headers,
      text: () => request.text(),
    },
    sessionStore(window.sessionStorage),
    true,
  );
}
