// Minimal Music Assistant WebSocket API client (MA >= 2.7, token auth).
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';

export default class MAClient extends EventEmitter {
  #url;
  #token;
  #log;
  #ws = null;
  #pending = new Map();
  #partial = new Map();
  #ready = false;
  #stopped = false;
  #retryDelay = 2000;
  #retryTimer = null;
  serverInfo = null;

  constructor(url, token, log) {
    super();
    this.#url = url.replace(/^http/, 'ws').replace(/\/+$/, '') + '/ws';
    this.#token = token;
    this.#log = log;
  }

  get ready() {
    return this.#ready;
  }

  start() {
    this.#stopped = false;
    this.#connect();
  }

  stop() {
    this.#stopped = true;
    clearTimeout(this.#retryTimer);
    this.#ws?.close();
  }

  #connect() {
    if (this.#stopped) return;
    this.#log.info(`[MA] Verbinde mit ${this.#url} ...`);
    const ws = new WebSocket(this.#url, { handshakeTimeout: 10000 });
    this.#ws = ws;
    let gotInfo = false;

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      // First message is always the server info
      if (!gotInfo && msg.server_id) {
        gotInfo = true;
        this.serverInfo = msg;
        this.#log.info(`[MA] Server ${msg.server_version}, Schema ${msg.schema_version}`);
        try {
          if (msg.schema_version >= 28) {
            if (!this.#token) throw new Error('Kein Token konfiguriert (ma_token) – ab MA 2.7 Pflicht.');
            const ok = await this.#send('auth', { token: this.#token });
            if (!ok) throw new Error('Token ungültig oder abgelaufen.');
          }
          this.#ready = true;
          this.#retryDelay = 2000;
          this.#log.info('[MA] Verbunden und angemeldet.');
          this.emit('ready');
        } catch (err) {
          this.#log.error(`[MA] Anmeldung fehlgeschlagen: ${err.message}`);
          ws.close();
        }
        return;
      }
      if (msg.event) {
        this.emit('event', msg);
        return;
      }
      if (msg.message_id && this.#pending.has(msg.message_id)) {
        const { resolve, reject } = this.#pending.get(msg.message_id);
        if (msg.error_code !== undefined) {
          this.#pending.delete(msg.message_id);
          this.#partial.delete(msg.message_id);
          reject(new Error(`MA-Fehler ${msg.error_code}: ${msg.details ?? ''}`));
          return;
        }
        if (msg.partial) {
          const buf = this.#partial.get(msg.message_id) ?? [];
          buf.push(...(msg.result ?? []));
          this.#partial.set(msg.message_id, buf);
          return;
        }
        this.#pending.delete(msg.message_id);
        const buf = this.#partial.get(msg.message_id);
        this.#partial.delete(msg.message_id);
        resolve(buf ? [...buf, ...(msg.result ?? [])] : msg.result);
      }
    });

    ws.on('close', () => {
      const wasReady = this.#ready;
      this.#ready = false;
      for (const { reject } of this.#pending.values()) reject(new Error('Verbindung zu MA getrennt'));
      this.#pending.clear();
      this.#partial.clear();
      if (wasReady) this.emit('disconnected');
      if (this.#stopped) return;
      this.#log.warn(`[MA] Verbindung weg – neuer Versuch in ${this.#retryDelay / 1000}s`);
      this.#retryTimer = setTimeout(() => this.#connect(), this.#retryDelay);
      this.#retryDelay = Math.min(this.#retryDelay * 2, 60000);
    });

    ws.on('error', (err) => this.#log.warn(`[MA] WebSocket-Fehler: ${err.message}`));
  }

  #send(command, args = {}, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      if (!this.#ws || this.#ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Keine Verbindung zu MA'));
        return;
      }
      const message_id = randomUUID().replace(/-/g, '');
      const timer = setTimeout(() => {
        if (this.#pending.delete(message_id)) reject(new Error(`Timeout bei ${command}`));
      }, timeoutMs);
      this.#pending.set(message_id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); }
      });
      this.#ws.send(JSON.stringify({ message_id, command, args }));
    });
  }

  command(command, args = {}, timeoutMs) {
    if (!this.#ready) return Promise.reject(new Error('MA nicht verbunden'));
    return this.#send(command, args, timeoutMs);
  }
}
