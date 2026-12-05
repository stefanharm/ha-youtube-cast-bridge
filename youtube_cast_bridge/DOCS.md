# YouTube Cast Bridge

Macht jeden Music-Assistant-Player zu einem Cast-Ziel in der **YouTube**- und **YouTube-Music**-App.
Die Kopplung läuft über **„Mit TV-Code verknüpfen“**, also über die YouTube-Server. Das Handy und
Home Assistant müssen dafür **nicht** im selben Netz oder VLAN sein.

## Voraussetzung

Music Assistant 2.7 oder neuer, in dem **YouTube Music** schon eingerichtet ist und funktioniert.
Teste das kurz: In Music Assistant einen Titel aus YouTube Music auf einem Lautsprecher abspielen.

## Einrichtung

**1. Token in Music Assistant erstellen**
Music Assistant öffnen → links unten auf dein Profil → **Token erstellen** → den langen Text kopieren.

**2. App konfigurieren**
**Einstellungen → Apps → YouTube Cast Bridge** → Reiter **Konfiguration** → oben rechts **⋮ → Als YAML bearbeiten**:

```yaml
ma_url: http://127.0.0.1:8095
ma_token: HIER_DEN_TOKEN_EINFÜGEN
speakers:
  - name: Wohnzimmer
  - name: Küche
show_pairing_code: true
dial_base_port: 8101
log_level: info
```

Unter `speakers` trägst du die Lautsprecher **genau so ein, wie sie in Music Assistant heißen**.
Unter diesem Namen erscheinen sie auch in der YouTube-App. Speichern.

**3. Starten und Protokoll prüfen**
Reiter **Info → Starten**, dann Reiter **Protokoll**. Ganz oben stehen alle Player aus Music Assistant.
Pro Lautsprecher muss eine Zeile wie `[Wohnzimmer] → MA-Player "Wohnzimmer"` kommen.
Steht dort `nicht gefunden`, ist der Name falsch geschrieben: Namen aus der Liste übernehmen, speichern, neu starten.

*Optional:* Soll der Lautsprecher in YouTube anders heißen als in Music Assistant, gib den MA-Namen extra an:
```yaml
  - name: Wohnzimmer      # Anzeige in YouTube
    player: Denon PMA-150H  # Name in Music Assistant
```

**4. Handy koppeln**
In Home Assistant erscheint pro Lautsprecher eine Benachrichtigung mit einem **TV-Code**.
Der Code steht auch im Protokoll und erneuert sich alle 5 Minuten.
Am Handy: **YouTube → Profilbild bzw. „Du“ → Zahnrad (Einstellungen) → „Auf dem Fernseher ansehen“ → „TV-Code eingeben“**.

Danach erscheint der Lautsprecher im **Cast-Symbol** von YouTube und YouTube Music. Jedes weitere Handy
koppelst du genauso, einmal pro Lautsprecher. Sind alle gekoppelt, `show_pairing_code: false` setzen.

## So funktioniert es

YouTube-App ⇄ YouTube-Server ⇄ **diese App** (gibt sich als „Fernseher“ aus) → Music Assistant
(`ytmusic://track/<videoId>`) → Lautsprecher.

Die Warteschlange gehört der YouTube-App: Ist ein Titel zu Ende, holt die App den nächsten aus der App.
„Don't stop the music“ wird für die betroffenen MA-Queues deshalb ausgeschaltet. Pause und Play aus
Home Assistant werden an die App zurückgemeldet. Wird in MA etwas anderes gestartet, gibt die App
den Lautsprecher frei.

## Grenzen

- Es wird nur Audio abgespielt. Bei normalen YouTube-Videos hörst du die Tonspur.
- Das YouTube-Cast-Protokoll ist inoffiziell (Bibliothek `yt-cast-receiver`). Ändert YouTube etwas,
  hilft meist ein Update der Bibliothek, also die Version in `app/package.json` anheben.
- Die Kopplungsdaten liegen in `/data`. App neu installieren heißt neu koppeln.

## Fehlersuche

- `Token ungültig`: Token in MA neu erstellen.
- `MA-Player … nicht gefunden`: Namen exakt aus der Player-Liste im Protokoll übernehmen.
- Titel startet nicht: Prüfen, ob der YouTube-Music-Provider in MA funktioniert (dort direkt etwas abspielen).
- `log_level: debug` liefert auch das Protokoll der YouTube-Seite.
