# /// script
# requires-python = ">=3.12"
# dependencies = ["diagrams>=0.24"]
# ///
"""Draw docs/architecture.svg with product icons. Run with `uv run docs/architecture.py`."""

import base64
from importlib.resources import files
from pathlib import Path

ICONS = files("resources")
W, H, ICON = 900, 600, 64
FONT = "font-family='-apple-system, Segoe UI, Helvetica, Arial, sans-serif'"

# name: (icon, x, y, label), where x, y is the icon centre.
NODES = {
    "client": ("onprem/client/client.png", 110, 200, "Claude or ChatGPT"),
    "local": ("programming/language/python.png", 410, 90, "olat-mcp on your computer"),
    "run": ("gcp/compute/run.png", 410, 300, "olat-mcp on Cloud Run"),
    "olat": ("onprem/compute/server.png", 790, 200, "OLAT (lms.uzh.ch)"),
    "uptime": ("gcp/operations/monitoring.png", 260, 470, "Uptime check"),
    "firestore": ("gcp/database/firestore.png", 410, 470, "Firestore"),
    "secrets": ("gcp/security/secret-manager.png", 560, 470, "Secret Manager"),
}
# (from, to, label)
EDGES = [
    ("client", "local", "stdio"),
    ("client", "run", "HTTPS"),
    ("local", "olat", "web pages, read-only"),
    ("run", "olat", "web pages, read-only"),
]
CLOUD = ["uptime", "firestore", "secrets"]
STROKE = "stroke='#59636e' stroke-width='1.5' fill='none'"


def node(name: str) -> str:
    """An icon with its label underneath."""
    icon, x, y, label = NODES[name]
    data = base64.b64encode(ICONS.joinpath(icon).read_bytes()).decode()
    half = ICON // 2
    return (
        f"<image href='data:image/png;base64,{data}' x='{x - half}' y='{y - half}' "
        f"width='{ICON}' height='{ICON}'/>"
        f"<text x='{x}' y='{y + half + 20}' text-anchor='middle' {FONT} font-size='14' "
        f"fill='#1f2328'>{label}</text>"
    )


def ends(start: str, end: str) -> tuple[float, float, float, float]:
    """Arrow ends just outside both icons."""
    _, x1, y1, _ = NODES[start]
    _, x2, y2, _ = NODES[end]
    dx, dy = x2 - x1, y2 - y1
    gap = 52 / (dx * dx + dy * dy) ** 0.5
    return x1 + dx * gap, y1 + dy * gap, x2 - dx * gap, y2 - dy * gap


def edge(start: str, end: str, label: str) -> str:
    """A straight arrow with an optional caption above its middle."""
    ax, ay, bx, by = ends(start, end)
    text = (
        f"<text x='{(ax + bx) / 2:.0f}' y='{(ay + by) / 2 - 10:.0f}' text-anchor='middle' "
        f"{FONT} font-size='12' fill='#59636e'>{label}</text>"
    )
    line = (
        f"<line x1='{ax:.0f}' y1='{ay:.0f}' x2='{bx:.0f}' y2='{by:.0f}' {STROKE} "
        "marker-end='url(#a)'/>"
    )
    return line + (text if label else "")


def tree(parent: str, children: list[str]) -> str:
    """Plain connectors from below the parent's label down to each child."""
    _, x, y, _ = NODES[parent]
    top, bus = y + ICON // 2 + 30, (y + NODES[children[0]][2]) // 2 + 20
    xs = [NODES[c][1] for c in children]
    leaf = NODES[children[0]][2] - ICON // 2 - 8
    lines = [(x, top, x, bus), (min(xs), bus, max(xs), bus)]
    lines += [(cx, bus, cx, leaf) for cx in xs]
    return "".join(f"<line x1='{a}' y1='{b}' x2='{c}' y2='{d}' {STROKE}/>" for a, b, c, d in lines)


def svg() -> str:
    """The whole drawing on a white card, so it reads the same in light and dark mode."""
    marker = (
        "<marker id='a' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='7' "
        "markerHeight='7' orient='auto'><path d='M0,0L10,5L0,10z' fill='#59636e'/></marker>"
    )
    card = f"<rect width='{W}' height='{H}' rx='12' fill='#ffffff'/>"
    cloud = (
        "<rect x='180' y='235' width='460' height='345' rx='10' fill='#f1f6fe' "
        f"stroke='#c8d9f5'/><text x='410' y='565' text-anchor='middle' {FONT} font-size='12' "
        "fill='#59636e'>"
        "Your Google Cloud project</text>"
    )
    body = tree("run", CLOUD) + "".join(edge(*e) for e in EDGES) + "".join(node(n) for n in NODES)
    return (
        f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {W} {H}' width='{W}' "
        f"height='{H}'><defs>{marker}</defs>{card}{cloud}{body}</svg>\n"
    )


Path(__file__).with_suffix(".svg").write_text(svg(), encoding="utf-8")
