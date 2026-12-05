# YouTube Cast Bridge für Home Assistant

Eine Home-Assistant-App (früher „Add-on“), mit der deine **Music-Assistant-Lautsprecher im Cast-Menü der
YouTube- und YouTube-Music-App** erscheinen – wie ein Chromecast. Titel am Handy aussuchen, Cast-Symbol
antippen, die Musik kommt aus dem Lautsprecher.

- 📱 Kopplung per **TV-Code** über die YouTube-Server – funktioniert auch über **VLAN- und DMZ-Grenzen**
- 🔊 Beliebig viele Lautsprecher, jeder ist ein eigenes Cast-Ziel
- 👨‍👩‍👧 Mehrere Handys gleichzeitig, gemeinsame Warteschlange
- ⏯️ Pause, Spulen, Lautstärke, nächster Titel – und Pause/Play aus Home Assistant wird an die App zurückgemeldet
- 🎵 Wiedergabe über **Music Assistant** mit deinem **YouTube-Premium**-Konto

```
YouTube-App ⇄ YouTube-Server ⇄ YouTube Cast Bridge ⇄ Music Assistant ⇄ Lautsprecher
```

## Voraussetzungen

- Home Assistant OS mit **Music Assistant 2.7+**
- **YouTube Premium**
- In Music Assistant: **YouTube-Music-Quelle** (Cookie) + App **„YT Music PO Token Generator“**
- Mindestens ein Lautsprecher in Music Assistant

## Installation

1. Home Assistant → **Einstellungen → Apps → App installieren** → oben rechts **⋮ → Repositories**
2. `https://github.com/stefanharm/ha-youtube-cast-bridge` hinzufügen
3. **YouTube Cast Bridge** installieren

👉 **Die komplette Schritt-für-Schritt-Anleitung** (Lautsprecher, YouTube Music, Cookie, Token, Koppeln,
Firewall, Fehlersuche) steht in **[DOCS.md](youtube_cast_bridge/DOCS.md)** – und in Home Assistant im
Reiter **Dokumentation** der App.

## Kurzkonfiguration

```yaml
ma_url: http://127.0.0.1:8095
ma_token: DEIN_MUSIC_ASSISTANT_TOKEN
speakers:
  - name: Küche                      # Name in der YouTube-App
    player: WLAN Lautsprecher Küche  # Name in Music Assistant (optional, wenn gleich)
show_pairing_code: true
dial_base_port: 8101
log_level: info
```

## Danksagung

Basiert auf [yt-cast-receiver](https://github.com/patrickkfkan/yt-cast-receiver) von Patrick Kan (MIT)
und nutzt die API von [Music Assistant](https://music-assistant.io).
