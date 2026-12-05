# YouTube Cast Bridge

Macht jeden Music-Assistant-Player zu einem Cast-Ziel in der **YouTube**- und **YouTube-Music**-App.
Die Kopplung läuft über **„Mit TV-Code verknüpfen“**, also über die YouTube-Server. Das Handy und
Home Assistant müssen dafür **nicht** im selben Netz oder VLAN sein.

## Voraussetzungen

- Music Assistant 2.7 oder neuer mit eingerichtetem **YouTube-Music**-Provider (dein Premium-Konto)
- Ein **Long-Lived-Token** aus Music Assistant: MA → Einstellungen → Profil → Token erstellen

## Einrichtung

1. Unter **Konfiguration** `ma_token` eintragen und unter `speakers` die Lautsprecher anlegen:
   ```yaml
   speakers:
     - name: Wohnzimmer      # so heißt er in der YouTube-App
       player: Wohnzimmer    # Name oder player_id in Music Assistant
     - name: Küche
       player: Küche
   ```
   Beim Start schreibt das Add-on alle verfügbaren MA-Player mit ihrer `player_id` ins Log.
2. Add-on starten. Pro Lautsprecher erscheint in Home Assistant eine Benachrichtigung mit dem **TV-Code**
   (steht auch im Log, wird alle 5 Minuten erneuert).
3. Am Handy: **YouTube → Profilbild → Einstellungen → „Auf dem Fernseher ansehen“ → „TV-Code eingeben“**.
4. Ab jetzt erscheint der Lautsprecher im **Cast-Menü** von YouTube und YouTube Music.

Jedes Handy wird einmal pro Lautsprecher gekoppelt. Mehrere Handys können gleichzeitig verbunden sein
und teilen sich die Warteschlange. Wenn alle gekoppelt sind, `show_pairing_code` ausschalten.

## So funktioniert es

YouTube-App ⇄ YouTube-Server ⇄ **dieses Add-on** (gibt sich als „Fernseher“ aus) → Music Assistant
(`ytmusic://track/<videoId>`) → Lautsprecher.

Die Warteschlange gehört der YouTube-App: Ist ein Titel zu Ende, holt das Add-on den nächsten aus der App.
„Don't stop the music“ wird für die betroffenen MA-Queues deshalb ausgeschaltet. Pause und Play aus
Home Assistant werden an die App zurückgemeldet. Wird in MA etwas anderes gestartet, gibt das Add-on
den Lautsprecher frei.

## Grenzen

- Es wird nur Audio abgespielt. Bei normalen YouTube-Videos hörst du die Tonspur.
- Das YouTube-Cast-Protokoll ist inoffiziell (Bibliothek `yt-cast-receiver`). Ändert YouTube etwas,
  hilft meist ein Update der Bibliothek, also die Version in `app/package.json` anheben.
- Die Kopplungsdaten liegen in `/data`. Add-on neu installieren heißt neu koppeln.

## Fehlersuche

- `Token ungültig`: Token in MA neu erstellen.
- `MA-Player … nicht gefunden`: Name oder `player_id` exakt aus der Liste im Log übernehmen.
- Titel startet nicht: Prüfen, ob der YouTube-Music-Provider in MA funktioniert (dort direkt etwas abspielen).
- `log_level: debug` liefert auch das Protokoll der YouTube-Seite.
