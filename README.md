# Revierplan

Karten-App für das eigene Jagdrevier: Reviergrenze, Ansitze mit Distanzringen (50, 100, 150, 200 m), Flächen und Orte.

- `index.html` ist die fertige App, gebaut aus `src/index.src.html` mit `python3 src/build.py`.
- `sw.js` hält App und Karte ohne Empfang verfügbar.
- `3d/` ist die 3D-Nebenkarte. Sie liest den Revierplan aus dem Browser-Speicher und rechnet alles auf dem Gerät. `erkennung.js` leitet die Vegetation aus Sentinel-2-Bildern ab und enthält die Helfer zum Teilen und Vereinen von Flächen, `modelle.js` die Figuren, `karte.js` die Ansicht. Neue Dateien auch in `sw.js` eintragen.
- Revierdaten liegen nur im Browser des Nutzers. **Keine Sicherungsdateien (`revierplan-*.json`) einchecken.**

Kartendaten und Wege: © basemap.de / BKG (CC BY 4.0). Höhen: [Mapterhorn und Datengeber](https://mapterhorn.com/attribution). Wind: Open-Meteo (CC BY 4.0). Luftbild: Esri, Vantor, Earthstar Geographics, GIS User Community, auf Wunsch Google (Maps JavaScript API mit eigenem Schlüssel, der nur im Browser liegt), dazu © GeoBasis-DE / LVermGeo ST (dl-de/by-2-0). Ortssuche: OpenStreetMap Nominatim. Flächenerkennung: enthält veränderte Copernicus-Sentinel-Daten. Bibliotheken: Leaflet 1.9.4 (BSD-2-Clause). Flächenverschneidung: Clipper 6.4.2 (Boost Software License 1.0), three.js r128 (MIT).
