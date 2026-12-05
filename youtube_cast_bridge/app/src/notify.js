// Shows / removes persistent notifications in Home Assistant via the Supervisor proxy.
const TOKEN = process.env.SUPERVISOR_TOKEN;
const BASE = 'http://supervisor/core/api/services/persistent_notification';

async function call(service, body, log) {
  if (!TOKEN) return; // not running as add-on (e.g. local test)
  try {
    const res = await fetch(`${BASE}/${service}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) log.warn(`[HA] Benachrichtigung (${service}) fehlgeschlagen: HTTP ${res.status}`);
  } catch (err) {
    log.warn(`[HA] Benachrichtigung (${service}) fehlgeschlagen: ${err.message}`);
  }
}

export function showNotification(id, title, message, log) {
  return call('create', { notification_id: id, title, message }, log);
}

export function dismissNotification(id, log) {
  return call('dismiss', { notification_id: id }, log);
}
