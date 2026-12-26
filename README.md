# Andor Lite – Die letzte Bastion

Ein kompakter, fan gemachter Taktik-Prototyp im Stil von *Die Legenden von Andor*. Alle Sprites, Kacheln, Sounds und Spielregeln in diesem Repository sind eigene, für diesen Prototypen erstellte Umsetzung; es werden keine Originalgrafiken oder externen Laufzeit-Abhängigkeiten geladen.

## Spielen

```bash
npm start
```

Danach `http://127.0.0.1:8080` öffnen. Der Server bindet ausschließlich an Loopback. Für das Handy muss die statische Seite auf einem eigenen Webspace oder über GitHub Pages bereitgestellt werden; siehe „Bereitstellen“.

- **Ziel:** Drei Bergkristalle in acht Runden in die Burg bringen.
- **Helden:** Ardan kämpft im Nahkampf und nutzt „Wirbelwind“; Lyra schießt mit Bogen und „Feuerpfeil“.
- **Aktionen:** Pro Held und Runde stehen 5 AP zur Verfügung. Gras und Wege kosten 1 AP, Wald 2 AP. Wasser und Fels sind unpassierbar.
- **Gegner:** Rote Markierungen zeigen die aktuellen Bewegungs- und Angriffabsichten. Brutes und der Schattentitan verfolgen die Burg.
- **Erholung:** Lebende Helden, die eine Runde auf dem Burgfeld beginnen, erholen 1 LP.
- **Sieg/Niederlage:** Sieg mit drei abgelieferten Kristallen. Niederlage bei 0 Burg-LP, zwei gefallenen Helden oder abgelaufener Zeit.
- **Speichern:** Der validierte Spielstand liegt ausschließlich im lokalen Browserspeicher. Beschädigte Stände werden nicht geladen und als Wiederherstellungskopie beiseitegelegt.

## Steuerung

| Eingabe | Aktion |
| --- | --- |
| Maus/Touch | Feld antippen beziehungsweise klicken |
| `1` | Bewegungsmodus |
| `2` | Angriff |
| `3` | Heldenfähigkeit |
| `4` | Held wechseln |
| `5` | Runde beenden |
| `R` | Gefallenen Helden auf der Burg beleben |
| `M` | Gegnerabsichten umschalten |
| `H` | Hilfe |
| Pfeiltasten/WASD + Enter | Brettersteuerung |
| Escape | Modus abbrechen oder Dialog schließen |

## Entwicklung

```bash
npm run check     # Syntax aller Browser-Module
npm test          # Regel-, Save-, Fuzz- und Balance-Tests
npm run balance   # Simulierte Reisen mit einem Testbot
npm run build     # Abhängigkeitsfreier statischer Build nach dist/
node scripts/generate_icons.mjs  # PNG- und SVG-Icons neu erzeugen
```

Das Projekt verwendet native ES-Module, Canvas, Web Audio, Local Storage und einen Service Worker. Es gibt keine Runtime-Pakete und keinen Build-Schritt mit Frameworks.

## Bereitstellen

Den Inhalt von `dist/` auf einem beliebigen statischen HTTPS-Webspace hochladen. Für GitHub Pages kann der Branch-Inhalt ebenfalls direkt als statische Seite dienen. Der Service Worker lädt beim Online-Zugriff frische Dateien und nutzt den Cache als Offline-Fallback. Lokale Spielstände bleiben geräte- und browserbezogen.

## Bewusste Lite-Entscheidungen

- Zwei statt vier Helden, eine übersichtliche Karte und acht kurze Runden.
- Deterministische Gegner-KI statt versteckter Würfelwurf.
- Klare Pixel statt weicher 3D-Effekte; `prefers-reduced-motion` deaktiviert auch Canvas-Effekte.
- Standard und Entspannt unterscheiden sich bei Burg-LP und Verstärkungsplan.
