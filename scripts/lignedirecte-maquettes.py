"""Site LigneDirecte : fabrique les 3 maquettes à partir de lignedirecte-site/index.html (la maquette 1).
Lancer après chaque modification de index.html : python3 scripts/lignedirecte-maquettes.py"""
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "lignedirecte-site"
MAQUETTES = [("1", "Clair", ""), ("2", "Nuit", "nuit"), ("3", "Éditorial", "edito")]

base = (SITE / "index.html").read_text()
for num, nom, theme in MAQUETTES:
    page = base.replace('<meta name="description"', '<meta name="robots" content="noindex">\n  <meta name="description"', 1)
    if theme:
        page = page.replace('<link rel="stylesheet" href="/style.css">', f'<link rel="stylesheet" href="/style.css">\n  <link rel="stylesheet" href="/theme-{theme}.css">')
        page = page.replace("<body>", f'<body class="theme-{theme}">', 1)
    liens = "".join(f'<a href="/maquette-{n}"{" aria-current=\"page\"" if n == num else ""}>{n} · {m}</a>' for n, m, _ in MAQUETTES)
    page = page.replace("</body>", f'<nav class="switcher" aria-label="Choisir une maquette"><span>Maquettes</span>{liens}</nav>\n</body>')
    (SITE / f"maquette-{num}.html").write_text(page)
print("Maquettes à jour.")
