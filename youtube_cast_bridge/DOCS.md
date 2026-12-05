# YouTube Cast Bridge

Mit dieser App erscheinen deine **Music-Assistant-Lautsprecher im Cast-Menü der YouTube- und YouTube-Music-App** –
genau wie ein Chromecast oder Smart-TV. Du suchst am Handy wie gewohnt einen Titel aus, tippst auf das
Cast-Symbol, und die Musik kommt aus deinem Lautsprecher.

Die Kopplung läuft über **„Mit TV-Code verknüpfen“**, also über die YouTube-Server. Handy und Home Assistant
müssen dafür **nicht im selben Netz** sein – das funktioniert auch, wenn Home Assistant in einer DMZ oder
einem eigenen VLAN steht.

```
YouTube-App (Handy) ⇄ YouTube-Server ⇄ YouTube Cast Bridge ⇄ Music Assistant ⇄ Lautsprecher
```

---

## Übersicht: Was du brauchst

| Was | Wofür |
|---|---|
| **Music Assistant** 2.7 oder neuer (als App in Home Assistant) | spielt die Musik ab |
| **YouTube-Premium**-Konto | Music Assistant spielt YouTube Music nur mit Premium |
| App **„YT Music PO Token Generator“** | wird von Music Assistant für YouTube Music benötigt |
| **YouTube-Music-Quelle** in Music Assistant (mit Cookie) | damit Music Assistant YouTube-Titel laden kann |
| mindestens ein **Lautsprecher** in Music Assistant | das Ziel |
| ein **Token** aus Music Assistant | damit diese App Music Assistant steuern darf |

> In Home Assistant heißen Add-ons seit 2026.2 **„Apps“**: *Einstellungen → Apps*.

---

## Schritt 1 – Lautsprecher in Music Assistant einrichten

Music Assistant muss deinen Lautsprecher kennen. Teste das zuerst: In Music Assistant unten in der
Abspielleiste auf das Lautsprecher-Symbol tippen – steht dort nur „Web (…)“ (der Browser), fehlt der Lautsprecher noch.

**Lautsprecher, der schon in Home Assistant ist** (z. B. ein ESPHome-Verstärker mit `media_player`):

1. Music Assistant → **Einstellungen → Plugins**: Das Plugin **„Home Assistant“** muss vorhanden sein
   (meist automatisch eingerichtet).
2. **Einstellungen → Wiedergabe-Anbieter** → **Hinzufügen** → **„Home Assistant MediaPlayers“**.
   *Der Eintrag erscheint erst, wenn das Home-Assistant-Plugin aktiv ist.*
3. Deinen Mediaplayer anhaken, speichern.

**Andere Lautsprecher:** Unter *Wiedergabe-Anbieter* den passenden Typ hinzufügen
(Chromecast, Sonos, HEOS, AirPlay, DLNA, WiiM, MusicCast …).

> **Getrennte Netze/VLANs:** Music Assistant findet Lautsprecher per Broadcast (mDNS/SSDP). Das geht nicht
> über VLAN-Grenzen. Lösungen: Lautsprecher über „Home Assistant MediaPlayers“ einbinden, bei Sonos/Chromecast/HEOS
> die IP fest eintragen, oder einen mDNS-Reflector zwischen den Netzen betreiben.

---

## Schritt 2 – YouTube Music in Music Assistant einrichten

### 2a) PO-Token-Generator installieren

Home Assistant → **Einstellungen → Apps → App installieren** → Abschnitt *Music Assistant* →
**„YT Music PO Token Generator“** → Installieren → **Starten** → „Beim Systemstart starten“ einschalten.

### 2b) Cookie holen (einmalig, ca. 3 Minuten)

Am PC mit **Firefox** (zuverlässiger als Chrome):

1. **Privates Fenster** öffnen (`Strg` + `Umschalt` + `P`) → **music.youtube.com** → mit dem Premium-Konto anmelden.
2. **F12** → Reiter **Netzwerkanalyse** → **F5** (Seite neu laden).
3. In YouTube Music links auf **Bibliothek** klicken.
4. Im Filterfeld der Netzwerkanalyse **`browse`** eingeben, einen Eintrag mit Methode **POST** suchen.
5. **Rechtsklick** darauf → **Kopieren → Anfrage-Kopfzeilen kopieren**.
6. In einen Texteditor einfügen. Die Zeile, die mit **`Cookie: `** beginnt, ist die richtige.
7. Das Cookie ist **alles nach `Cookie: ` bis zum Zeilenende**:
   - beginnt mit **`SOCS=`** (oder einem anderen Namen, aber **ohne** `Cookie: ` davor)
   - endet mit dem letzten Zeichen dieser Zeile (die nächste Zeile, z. B. `Priority:` oder `TE:`, gehört nicht dazu)
   - muss **`__Secure-3PAPISID`** enthalten
   - darf **kein „…“** enthalten (sonst ist es abgeschnitten)
8. Das private Fenster **schließen – nicht abmelden!** Abmelden macht das Cookie sofort ungültig.

> ⚠️ **Das Cookie ist wie ein Passwort.** Wer es hat, kann dein Google-Konto nutzen. Nicht in Chats, Foren
> oder Issues posten. Ist es doch passiert: neues Cookie holen und die alte Sitzung unter
> *myaccount.google.com → Sicherheit → Deine Geräte* abmelden.

**Typische Stolpersteine beim Kopieren:**

- *Chrome → „Copy as cURL“* enthält beim ersten Seitenaufruf (`music.youtube.com/`) **kein** Cookie – deshalb einen
  `browse`-Eintrag nehmen bzw. gleich Firefox verwenden.
- Steht beim zweiten Einfügen wieder derselbe Text da, hat sich die Zwischenablage nicht geändert.

### 2c) Quelle anlegen

Music Assistant → **Einstellungen → Musikquellen** (je nach Version „Musikanbieter“) → **Hinzufügen** → **YouTube Music**:

- **Benutzername:** deine Google-Mail-Adresse
- **Anmelde-Cookie:** das Cookie aus 2b
- **PO-Token-Server-URL:** Standardwert lassen

Test: In Music Assistant einen Titel aus YouTube Music suchen und auf deinem Lautsprecher abspielen.
**Erst wenn das funktioniert, mit Schritt 3 weitermachen.**

---

## Schritt 3 – Token für diese App erstellen

Music Assistant → links unten **Profil** → Abschnitt **Long-lived access token** → **Token erstellen**
(Name z. B. „YouTube Cast“) → den angezeigten Text sofort kopieren (er wird nur einmal angezeigt).

---

## Schritt 4 – App installieren und konfigurieren

1. Home Assistant → **Einstellungen → Apps → App installieren** → oben rechts **⋮ → Repositories** →
   `https://github.com/stefanharm/ha-youtube-cast-bridge` hinzufügen.
2. **YouTube Cast Bridge** öffnen → **Installieren**.
3. Reiter **Konfiguration** → **⋮ → Als YAML bearbeiten**:

```yaml
ma_url: http://127.0.0.1:8095
ma_token: HIER_DEN_TOKEN_AUS_SCHRITT_3
speakers:
  - name: Küche
    player: WLAN Lautsprecher Küche
show_pairing_code: true
dial_base_port: 8101
log_level: info
```

| Option | Bedeutung |
|---|---|
| `name` | So heißt der Lautsprecher im Cast-Menü der YouTube-App |
| `player` | Name oder `player_id` des Players **in Music Assistant**. Weglassen, wenn er dort genauso heißt wie `name` |
| `show_pairing_code` | TV-Code als Benachrichtigung in Home Assistant anzeigen. Nach dem Koppeln aller Handys auf `false` |
| `dial_base_port` | Nur ändern, wenn der Port belegt ist |
| `log_level` | `debug` für die Fehlersuche |

4. Speichern → Reiter **Info → Starten** → Reiter **Protokoll** prüfen. So sieht es richtig aus:

```
[MA] Verbunden und angemeldet.
[MA] YouTube-Music-Quelle gefunden: ytmusic--xxxx
[MA] Verfügbare Player (1):
        - "WLAN Lautsprecher Küche"  (player_id: media_player.…)
[Küche] → MA-Player "WLAN Lautsprecher Küche" (media_player.…)
[Küche] YouTube-Empfänger läuft.
[Küche] TV-Code: 123 456 789 012  (gilt 5 Minuten, wird automatisch erneuert)
```

> **Tipp:** Weißt du den genauen Player-Namen nicht, starte die App einfach – die Liste
> „Verfügbare Player“ im Protokoll zeigt alle Namen zum Kopieren.

---

## Schritt 5 – Handy koppeln (einmalig pro Handy und Lautsprecher)

1. In Home Assistant erscheint eine Benachrichtigung **„YouTube koppeln: Küche“** mit dem TV-Code
   (steht auch im Protokoll; erneuert sich alle 5 Minuten).
2. Am Handy: **YouTube → Profilbild / „Du“ → Zahnrad → „Auf dem Fernseher ansehen“ → „TV-Code eingeben“**.
3. Fertig – ab jetzt steht der Lautsprecher im **Cast-Menü** von YouTube und YouTube Music.

**Abspielen:** Cast-Symbol → Lautsprecher wählen → **einen Titel antippen**.
Direkt nach dem Verbinden ist „Play“ ausgegraut – das ist normal, es läuft ja noch nichts.

Mehrere Handys können gleichzeitig verbunden sein und teilen sich eine Warteschlange.

---

## So funktioniert es im Hintergrund

- Die App gibt sich bei YouTube als „Fernseher“ aus (Bibliothek `yt-cast-receiver`).
- Wählst du einen Titel, schickt sie `ytmusic://track/<videoId>` an Music Assistant, das ihn über dein
  Premium-Konto abspielt.
- **Die Warteschlange gehört der YouTube-App:** Ist ein Titel zu Ende, holt die App den nächsten.
  „Don't stop the music“ wird deshalb für diesen Lautsprecher in Music Assistant ausgeschaltet.
- Pause/Play aus Home Assistant wird an die YouTube-App zurückgemeldet. Startest du in Music Assistant etwas
  anderes, gibt die App den Lautsprecher frei.
- Nach einem Neustart von Music Assistant sucht die App ihre Lautsprecher automatisch wieder.

---

## Netzwerk & Firewall

- **Handy ↔ App:** läuft über die YouTube-Server, keine Regel nötig.
- **Lautsprecher → Music Assistant:** Der Lautsprecher holt den Audiostream **selbst** bei Music Assistant ab.
  Die Adresse steht im Music-Assistant-Protokoll:
  `Started streamserver on 10.0.100.10:8097`
  → Lautsprecher-Netz muss diese IP auf **TCP 8097–8100** erreichen dürfen. Fehlt die Regel, wird der Titel
  „gespielt“, aber es kommt kein Ton.
- **Home Assistant → YouTube/Google:** Internetzugang nötig (App und Music Assistant).

---

## Fehlersuche

Die Uhrzeiten im Protokoll dieser App sind **UTC** (Österreich/Deutschland: +1 h im Winter, +2 h im Sommer).

| Meldung / Symptom | Ursache | Lösung |
|---|---|---|
| `Kein Token konfiguriert (ma_token)` | Token fehlt | Schritt 3, in Konfiguration eintragen, App neu starten |
| `Token ungültig oder abgelaufen` | Token gelöscht/falsch kopiert | Neues Token erstellen |
| `MA-Player "…" (noch) nicht gefunden` | Name falsch oder Lautsprecher in MA nicht vorhanden | Namen exakt aus „Verfügbare Player“ übernehmen; Schritt 1 prüfen |
| `Keine YouTube-Music-Quelle in Music Assistant eingerichtet` | Schritt 2 fehlt | Schritt 2 |
| `MA-Fehler 2: There is nothing to play here` / im MA-Log `ytmusic is not available` | YouTube-Music-Quelle fehlt oder funktioniert nicht | Schritt 2, in MA selbst einen Titel testen |
| YouTube-Music-Quelle: „Anmeldung fehlgeschlagen“ | Cookie unvollständig, mit `Cookie: ` davor, oder Sitzung abgemeldet | Neues Cookie (2b), Fenster nur schließen |
| MA-Log: `401` / `cookies expired` | Cookie abgelaufen (passiert nach Monaten) | Neues Cookie holen und in der YouTube-Music-Quelle ersetzen |
| MA: „PO-Token-Server ist nicht erreichbar“ | Generator läuft nicht | App „YT Music PO Token Generator“ starten |
| Gekoppelt, aber „Play“ ausgegraut | Noch kein Titel gewählt | In der App einen Titel antippen |
| `Spiele …` im Protokoll, aber kein Ton | Lautsprecher erreicht den MA-Streamserver nicht | Firewall-Regel (siehe oben) |
| Music-Assistant-Oberfläche hängt bei „Verbinde mit Server“ | MA startet neu / installiert Pakete (z. B. beim ersten Einrichten von YouTube Music) | Ein paar Minuten warten, Seite neu laden |
| `[YOUTUBEJS] Failed to extract … decipher function` | Nur Vorschläge der Bibliothek betroffen | Ignorieren |

Für mehr Details `log_level: debug` setzen.

---

## Grenzen

- Es wird nur **Audio** abgespielt (bei Videos die Tonspur).
- Das YouTube-Cast-Protokoll ist inoffiziell. Ändert YouTube etwas, hilft meist ein Update dieser App.
- Die Kopplungsdaten liegen im App-Datenordner. App neu installieren → Handys neu koppeln.
