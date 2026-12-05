// YouTube Cast Bridge – lets the YouTube / YouTube Music app cast to Music Assistant players.
import fs from 'node:fs';
import YouTubeCastReceiver from 'yt-cast-receiver';
import MAClient from './ma-client.js';
import MAPlayer from './ma-player.js';
import JsonFileDataStore from './datastore.js';
import { showNotification, dismissNotification } from './notify.js';

const OPTIONS_FILE = process.env.OPTIONS_FILE || '/data/options.json';
const DATA_DIR = process.env.DATA_DIR || '/data';

const opts = JSON.parse(fs.readFileSync(OPTIONS_FILE, 'utf8'));
const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const level = LEVELS[opts.log_level] ?? 2;
const ts = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const log = {
  error: (m) => level >= 0 && console.error(`${ts()} ERROR ${m}`),
  warn: (m) => level >= 1 && console.warn(`${ts()} WARN  ${m}`),
  info: (m) => level >= 2 && console.log(`${ts()} INFO  ${m}`),
  debug: (m) => level >= 3 && console.log(`${ts()} DEBUG ${m}`)
};

const speakers = (opts.speakers ?? [])
  .filter((s) => s?.name)
  .map((s) => ({ ...s, player: s.player?.trim() || s.name }));
if (speakers.length === 0) {
  log.error('Keine Lautsprecher konfiguriert. Unter "Konfiguration" → speakers mindestens einen Eintrag anlegen.');
  log.error('Beispiel:  - name: Wohnzimmer   (genau so, wie der Player in Music Assistant heißt)');
}

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'speaker';
const formatCode = (code) => String(code).replace(/\D/g, '').replace(/(\d{3})(?=\d)/g, '$1 ');

const ma = new MAClient(opts.ma_url, opts.ma_token, log);
const bridges = [];

// ---------- one YouTube "screen" per speaker ----------
speakers.forEach((spk, i) => {
  const key = slug(spk.name);
  const player = new MAPlayer(ma, spk.name, log);
  const receiver = new YouTubeCastReceiver(player, {
    device: {
      name: spk.name,
      screenName: spk.name,
      brand: 'Music Assistant',
      model: 'YouTube Cast Bridge'
    },
    dial: { port: (opts.dial_base_port ?? 8101) + i },
    dataStore: new JsonFileDataStore(DATA_DIR, key),
    logLevel: opts.log_level === 'debug' ? 'debug' : 'warn'
  });
  const notifId = `youtube_cast_bridge_${key}`;

  receiver.on('senderConnect', (sender) => {
    log.info(`[${spk.name}] Verbunden: ${sender?.name ?? 'YouTube-App'}${sender?.user?.name ? ` (${sender.user.name})` : ''}`);
    dismissNotification(notifId, log);
  });
  receiver.on('senderDisconnect', (sender) => {
    log.info(`[${spk.name}] Getrennt: ${sender?.name ?? 'YouTube-App'}`);
  });
  receiver.on('error', (err) => log.warn(`[${spk.name}] Receiver-Fehler: ${err?.message ?? err}`));
  receiver.on('terminate', (err) => {
    log.error(`[${spk.name}] Receiver abgestürzt (${err?.message ?? err}) – Neustart in 15s`);
    setTimeout(() => startReceiver(bridge).catch(() => {}), 15000);
  });

  const bridge = { spk, key, player, receiver, notifId };
  bridges.push(bridge);
});

async function startReceiver(b) {
  try { await b.receiver.stop(); } catch { /* not running */ }
  await b.receiver.start();
  log.info(`[${b.spk.name}] YouTube-Empfänger läuft.`);

  const pairing = b.receiver.getPairingCodeRequestService();
  pairing.removeAllListeners();
  pairing.on('response', (code) => {
    const pretty = formatCode(code);
    log.info(`[${b.spk.name}] TV-Code: ${pretty}  (gilt 5 Minuten, wird automatisch erneuert)`);
    if (opts.show_pairing_code !== false) {
      showNotification(
        b.notifId,
        `YouTube koppeln: ${b.spk.name}`,
        `**TV-Code: ${pretty}**\n\nYouTube-App → Profilbild → Einstellungen → ` +
        `„Auf dem Fernseher ansehen“ → „TV-Code eingeben“.\n\n` +
        `Der Code erneuert sich alle 5 Minuten. Danach erscheint „${b.spk.name}“ im Cast-Menü.`,
        log
      );
    }
  });
  pairing.on('error', (err) => {
    log.warn(`[${b.spk.name}] TV-Code konnte nicht geholt werden: ${err?.message ?? err} – neuer Versuch in 60s`);
    setTimeout(() => pairing.start(), 60000);
  });
  pairing.start();
}

// ---------- map speakers to MA players whenever MA (re)connects ----------
let mapRetryTimer = null;

async function checkYtMusic() {
  try {
    const provs = await ma.command('providers');
    const ytm = (provs ?? []).filter((p) => p.domain === 'ytmusic');
    if (ytm.length === 0) {
      log.error('[MA] Keine YouTube-Music-Quelle in Music Assistant eingerichtet! ' +
        'MA → Einstellungen → Musikquellen → hinzufügen → YouTube Music. Ohne sie kann nichts abgespielt werden.');
      return false;
    }
    if (!ytm.some((p) => p.available !== false)) {
      log.error('[MA] YouTube-Music-Quelle ist eingerichtet, aber nicht verfügbar (Cookie / PO-Token-Generator prüfen).');
      return false;
    }
    log.info(`[MA] YouTube-Music-Quelle gefunden: ${ytm.map((p) => p.instance_id).join(', ')}`);
    return true;
  } catch {
    return true; // providers command not available – don't block
  }
}

async function mapPlayers(reason) {
  clearTimeout(mapRetryTimer);
  if (!ma.ready) return;
  let players = [];
  try {
    players = await ma.command('players/all');
  } catch (err) {
    log.error(`[MA] Spielerliste nicht abrufbar: ${err.message}`);
    mapRetryTimer = setTimeout(() => mapPlayers('retry'), 15000);
    return;
  }
  const unmapped = bridges.filter((b) => !b.player.playerId);
  if (reason === 'ready' || unmapped.length > 0) {
    log.info(`[MA] Verfügbare Player (${players.length}):`);
    for (const p of players) log.info(`        - "${p.name}"  (player_id: ${p.player_id})`);
  }
  let missing = 0;
  for (const b of bridges) {
    const want = String(b.spk.player).trim().toLowerCase();
    const match = players.find((p) => p.player_id.toLowerCase() === want) ??
      players.find((p) => p.name?.trim().toLowerCase() === want);
    if (!match) {
      missing++;
      if (b.player.playerId === null || reason !== 'player_event') {
        log.warn(`[${b.spk.name}] MA-Player "${b.spk.player}" (noch) nicht gefunden – ich prüfe weiter.`);
      }
      b.player.playerId = null;
      continue;
    }
    if (b.player.playerId === match.player_id && reason === 'player_event') continue;
    b.player.playerId = match.player_id;
    log.info(`[${b.spk.name}] → MA-Player "${match.name}" (${match.player_id})`);
    for (const [cmd, args] of [
      ['player_queues/dont_stop_the_music', { queue_id: match.player_id, dont_stop_the_music_enabled: false }],
      ['player_queues/autoplay', { queue_id: match.player_id, autoplay_enabled: false }]
    ]) {
      try { await ma.command(cmd, args); } catch { /* not available in this MA version */ }
    }
    await b.player.refreshState();
  }
  // Players load a few seconds after MA starts – keep looking until all are found.
  if (missing > 0) mapRetryTimer = setTimeout(() => mapPlayers('retry'), 15000);
}

ma.on('ready', async () => {
  await checkYtMusic();
  await mapPlayers('ready');
});
ma.on('event', (e) => {
  if (e.event === 'player_added' && bridges.some((b) => !b.player.playerId)) mapPlayers('player_event');
  if (e.event === 'providers_updated') checkYtMusic();
});

// ---------- start ----------
ma.start();
for (const b of bridges) {
  startReceiver(b).catch((err) => log.error(`[${b.spk.name}] Start fehlgeschlagen: ${err.message}`));
}

const shutdown = async () => {
  log.info('Beende ...');
  for (const b of bridges) {
    try { await b.receiver.stop(); } catch { /* ignore */ }
  }
  ma.stop();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
