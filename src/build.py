"""Baut ../index.html aus index.src.html. Leaflet und Clipper liegen in src/vendor."""
import pathlib
H=pathlib.Path(__file__).parent
s=(H/'index.src.html').read_text()
s=s.replace('/*LEAFLET_CSS*/',(H/'vendor/leaflet.css').read_text().replace('url(images/','url(data:,'))
s=s.replace('/*LEAFLET_JS*/',(H/'vendor/leaflet.js').read_text().replace('//# sourceMappingURL=leaflet.js.map',''))
f=(H/'vendor/clipper.js').read_text()+(H/'flaechen.js').read_text()
s=s.replace('/*FLAECHEN_JS*/',f)
(H.parent/'3d/flaechen.js').write_text(f) # dieselbe Datei für die 3D-Karte
s=s.replace('/*VORSCHAU*/','').replace('<!--PWA-->','<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-180.png"><link rel="apple-touch-icon" href="icon-180.png">')
(H.parent/'index.html').write_text(s)
