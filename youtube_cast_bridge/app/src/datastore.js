// Persists yt-cast-receiver session data (screen id, lounge token, ...) in /data,
// so the pairing with your phone survives add-on restarts and updates.
import { DataStore } from 'yt-cast-receiver';
import fs from 'node:fs/promises';
import path from 'node:path';

export default class JsonFileDataStore extends DataStore {
  #file;
  #cache = null;

  constructor(dir, key) {
    super();
    this.#file = path.join(dir, `session-${key}.json`);
  }

  async #load() {
    if (this.#cache) return this.#cache;
    try {
      this.#cache = JSON.parse(await fs.readFile(this.#file, 'utf8'));
    } catch {
      this.#cache = {};
    }
    return this.#cache;
  }

  async set(key, value) {
    const data = await this.#load();
    data[key] = value;
    await fs.mkdir(path.dirname(this.#file), { recursive: true });
    const tmp = `${this.#file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 2));
    await fs.rename(tmp, this.#file);
  }

  async get(key) {
    const data = await this.#load();
    return key in data ? data[key] : null;
  }

  async clear() {
    this.#cache = {};
    await fs.rm(this.#file, { force: true });
  }
}
