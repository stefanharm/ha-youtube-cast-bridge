// yt-cast-receiver Player implementation that plays everything on a Music Assistant player.
import { Player, PLAYER_STATUSES } from 'yt-cast-receiver';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default class MAPlayer extends Player {
  #ma;
  #log;
  #name;
  playerId = null; // MA player_id == queue_id

  #queue = null; // latest MA queue state
  #player = null; // latest MA player state
  #currentVideoId = null; // video we asked MA to play
  #owned = false; // MA is currently playing *our* video
  #sawPlaying = false;
  #endHandled = false;
  #busy = 0; // >0 while our own commands are running -> ignore transient MA states
  #lastVolume = { level: 50, muted: false };
  #volumeOverride = null; // optimistic volume while MA/the speaker catch up: { level, muted, until }
  #volumeTimer = null; // debounce: only the latest volume of a quick series is sent to MA
  #pendingVolume = null;

  constructor(ma, name, log) {
    super();
    this.#ma = ma;
    this.#name = name;
    this.#log = log;
    ma.on('event', (e) => this.#onEvent(e));
    ma.on('disconnected', () => {
      if (this.#owned) {
        this.#owned = false;
        this.notifyExternalStateChange(PLAYER_STATUSES.STOPPED).catch(() => {});
      }
    });
  }

  // ---------- helpers ----------
  async #withBusy(fn) {
    this.#busy++;
    try {
      return await fn();
    } finally {
      // keep ignoring MA's transient states for a moment
      setTimeout(() => { this.#busy--; }, 1500);
    }
  }

  #queueMatchesVideo(q) {
    if (!q?.current_item || !this.#currentVideoId) return false;
    return JSON.stringify(q.current_item).includes(this.#currentVideoId);
  }

  async refreshState() {
    if (!this.playerId) return;
    try {
      this.#queue = await this.#ma.command('player_queues/get', { queue_id: this.playerId });
    } catch { /* older/newer API: ignore */ }
    try {
      this.#player = await this.#ma.command('players/get', { player_id: this.playerId });
    } catch { /* ignore */ }
  }

  async #waitFor(predicate, timeoutMs) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (predicate()) return true;
      await sleep(250);
    }
    return predicate();
  }

  // ---------- MA events ----------
  #onEvent(e) {
    if (!this.playerId || e.object_id !== this.playerId) return;
    if (e.event === 'player_updated' && e.data) {
      const prevVol = this.#player ? { level: this.#player.volume_level, muted: !!this.#player.volume_muted } : null;
      this.#player = e.data;
      const vol = { level: e.data.volume_level, muted: !!e.data.volume_muted };
      if (typeof vol.level !== 'number') return;
      const ov = this.#volumeOverride;
      if (ov) {
        // speaker has reached what the phone asked for -> drop the override
        if (vol.level === ov.level && vol.muted === ov.muted) this.#volumeOverride = null;
        return;
      }
      // volume changed outside YouTube (HA dashboard, MA app, buttons) -> move the slider on the phone
      if (prevVol && (prevVol.level !== vol.level || prevVol.muted !== vol.muted) && this.#owned) {
        this.#lastVolume = vol;
        this.notifyExternalStateChange().catch(() => {});
      }
      return;
    }
    if (e.event === 'queue_time_updated' && this.#queue) {
      this.#queue.elapsed_time = e.data;
      this.#queue.elapsed_time_last_updated = Date.now() / 1000;
      return;
    }
    if (e.event !== 'queue_updated' || !e.data) return;
    const prev = this.#queue;
    const q = e.data;
    this.#queue = q;
    if (this.#busy > 0 || !this.#currentVideoId) return;

    const ours = this.#queueMatchesVideo(q);
    if (ours && q.state === 'playing') {
      this.#owned = true;
      this.#sawPlaying = true;
    }
    if (!this.#owned) return;

    // Something else was started in MA (other track / other source) -> we lost the player.
    if (!ours && q.current_item) {
      this.#log.info(`[${this.#name}] In MA wurde etwas anderes gestartet – Cast-Sitzung pausiert.`);
      this.#owned = false;
      this.notifyExternalStateChange(PLAYER_STATUSES.STOPPED).catch(() => {});
      return;
    }

    // Track finished -> let yt-cast-receiver play the next video of the YouTube queue.
    const duration = q.current_item?.duration ?? 0;
    const nearEnd = duration > 0 && (q.elapsed_time ?? 0) >= duration - 4;
    const ended = q.ended === true || (q.state === 'idle' && this.#sawPlaying && nearEnd);
    if (ended && !this.#endHandled) {
      this.#endHandled = true;
      this.#log.info(`[${this.#name}] Titel zu Ende – nächster aus der YouTube-Warteschlange.`);
      this.next().catch((err) => this.#log.error(`[${this.#name}] next() fehlgeschlagen: ${err.message}`));
      return;
    }

    // Pause / play / stop done outside YouTube (HA dashboard, MA app, ...): tell the phone.
    if (prev?.state !== q.state) {
      if (q.state === 'paused' && this.status === PLAYER_STATUSES.PLAYING) {
        this.notifyExternalStateChange(PLAYER_STATUSES.PAUSED).catch(() => {});
      } else if (q.state === 'playing' && this.status === PLAYER_STATUSES.PAUSED) {
        this.notifyExternalStateChange(PLAYER_STATUSES.PLAYING).catch(() => {});
      } else if (q.state === 'idle' && !ended &&
        (this.status === PLAYER_STATUSES.PLAYING || this.status === PLAYER_STATUSES.PAUSED)) {
        this.notifyExternalStateChange(PLAYER_STATUSES.STOPPED).catch(() => {});
      }
    }
  }

  // ---------- Player implementation ----------
  async doPlay(video, position) {
    if (!this.playerId) {
      this.#log.error(`[${this.#name}] Kein MA-Player zugeordnet.`);
      return false;
    }
    return this.#withBusy(async () => {
      this.#log.info(`[${this.#name}] Spiele ${video.id} ab ${Math.round(position)}s`);
      this.#currentVideoId = video.id;
      this.#owned = false;
      this.#sawPlaying = false;
      this.#endHandled = false;
      try {
        await this.#ma.command('player_queues/play_media', {
          queue_id: this.playerId,
          media: [`ytmusic://track/${video.id}`],
          option: 'replace'
        }, 60000);
      } catch (err) {
        this.#log.error(`[${this.#name}] MA konnte ${video.id} nicht abspielen: ${err.message}`);
        return false;
      }
      const started = await this.#waitFor(
        () => this.#queue?.state === 'playing' && this.#queueMatchesVideo(this.#queue), 30000);
      if (!started) await this.refreshState();
      if (this.#queueMatchesVideo(this.#queue)) {
        this.#owned = true;
        this.#sawPlaying = this.#queue?.state === 'playing';
      }
      if (position > 2) {
        try {
          await this.#ma.command('player_queues/seek', { queue_id: this.playerId, position: Math.floor(position) });
        } catch (err) {
          this.#log.warn(`[${this.#name}] Seek fehlgeschlagen: ${err.message}`);
        }
      }
      return true;
    });
  }

  async doPause() {
    return this.#withBusy(async () => {
      try {
        await this.#ma.command('player_queues/pause', { queue_id: this.playerId });
        return true;
      } catch (err) {
        this.#log.error(`[${this.#name}] Pause fehlgeschlagen: ${err.message}`);
        return false;
      }
    });
  }

  async doResume() {
    return this.#withBusy(async () => {
      try {
        await this.#ma.command('player_queues/play', { queue_id: this.playerId });
        this.#owned = true;
        return true;
      } catch (err) {
        this.#log.error(`[${this.#name}] Fortsetzen fehlgeschlagen: ${err.message}`);
        return false;
      }
    });
  }

  async doStop() {
    return this.#withBusy(async () => {
      this.#owned = false;
      this.#currentVideoId = null;
      try {
        await this.#ma.command('player_queues/stop', { queue_id: this.playerId });
      } catch (err) {
        this.#log.warn(`[${this.#name}] Stop fehlgeschlagen: ${err.message}`);
      }
      return true;
    });
  }

  async doSeek(position) {
    return this.#withBusy(async () => {
      try {
        await this.#ma.command('player_queues/seek', { queue_id: this.playerId, position: Math.floor(position) });
        if (this.#queue) {
          this.#queue.elapsed_time = position;
          this.#queue.elapsed_time_last_updated = Date.now() / 1000;
        }
        return true;
      } catch (err) {
        this.#log.error(`[${this.#name}] Seek fehlgeschlagen: ${err.message}`);
        return false;
      }
    });
  }

  async doSetVolume(volume) {
    const level = Math.max(0, Math.min(100, Math.round(volume.level)));
    const target = { level, muted: !!volume.muted };
    // Answer the phone immediately with the new value, so its slider doesn't jump back
    // while Music Assistant -> Home Assistant -> speaker are still applying it.
    this.#volumeOverride = { ...target, until: Date.now() + 4000 };
    this.#lastVolume = target;
    this.#pendingVolume = target;
    clearTimeout(this.#volumeTimer);
    this.#volumeTimer = setTimeout(() => this.#flushVolume(), 150);
    return true;
  }

  async #flushVolume() {
    const v = this.#pendingVolume;
    this.#pendingVolume = null;
    if (!v || !this.playerId) return;
    try {
      const curMuted = !!this.#player?.volume_muted;
      if (v.muted !== curMuted) {
        await this.#ma.command('players/cmd/volume_mute', { player_id: this.playerId, muted: v.muted });
      }
      if (!v.muted || typeof this.#player?.volume_level !== 'number' || this.#player.volume_level !== v.level) {
        await this.#ma.command('players/cmd/volume_set', { player_id: this.playerId, volume_level: v.level });
      }
      if (this.#volumeOverride) this.#volumeOverride.until = Date.now() + 4000;
    } catch (err) {
      this.#log.warn(`[${this.#name}] Lautstärke fehlgeschlagen: ${err.message}`);
      this.#volumeOverride = null;
      this.notifyExternalStateChange().catch(() => {}); // show the real volume again
    }
  }

  async doGetVolume() {
    const ov = this.#volumeOverride;
    if (ov && (Date.now() < ov.until || this.#pendingVolume)) return { level: ov.level, muted: ov.muted };
    this.#volumeOverride = null;
    if (this.#player && typeof this.#player.volume_level === 'number') {
      return { level: this.#player.volume_level, muted: !!this.#player.volume_muted };
    }
    return this.#lastVolume;
  }

  async doGetPosition() {
    const q = this.#queue;
    if (!q || !this.#queueMatchesVideo(q)) return 0;
    let pos = q.elapsed_time ?? 0;
    if (q.state === 'playing' && q.elapsed_time_last_updated) {
      pos += Math.max(0, Date.now() / 1000 - q.elapsed_time_last_updated) * (q.playback_speed ?? 1);
    }
    return pos;
  }

  async doGetDuration() {
    const q = this.#queue;
    if (!q || !this.#queueMatchesVideo(q)) return 0;
    return q.current_item?.duration ?? 0;
  }
}
