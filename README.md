# Revierplan

Karten-App für das eigene Jagdrevier: Reviergrenze, Ansitze mit Distanzringen (50, 100, 150, 200 m), Flächen und Orte.

- `index.html` ist die fertige App, gebaut aus `src/index.src.html` mit `python3 src/build.py`.
- `sw.js` hält App und Karte ohne Empfang verfügbar.
- Revierdaten liegen nur im Browser des Nutzers. **Keine Sicherungsdateien (`revierplan-*.json`) einchecken.**

Kartendaten: © basemap.de / BKG (CC BY 4.0), © GeoBasis-DE / LVermGeo ST (dl-de/by-2-0). Ortssuche: OpenStreetMap Nominatim. Kartenbibliothek: Leaflet 1.9.4 (BSD-2-Clause).
