# /// script
# requires-python = ">=3.12"
# dependencies = ["diagrams>=0.24"]
# ///
"""Draw docs/architecture.png. Needs Graphviz; run with `uv run docs/architecture.py`."""

from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.gcp.compute import Run
from diagrams.gcp.database import Firestore
from diagrams.gcp.devtools import Scheduler
from diagrams.gcp.security import SecretManager
from diagrams.generic.device import Mobile
from diagrams.onprem.client import Client
from diagrams.onprem.compute import Server
from diagrams.programming.language import Python

OUT = Path(__file__).with_suffix("")
GRAPH = {
    "fontname": "Helvetica",
    "bgcolor": "white",
    "pad": "0.4",
    "dpi": "110",
    "splines": "spline",
    "nodesep": "0.6",
    "ranksep": "1.2",
}
NODE = {"fontname": "Helvetica", "fontsize": "13"}
EDGE = {"fontname": "Helvetica", "fontsize": "11", "color": "#555555"}


def label(text: str) -> Edge:
    """An edge with a small caption."""
    return Edge(label=text, **EDGE)


with Diagram("", filename=str(OUT), show=False, direction="LR", graph_attr=GRAPH, node_attr=NODE):
    with Cluster("MCP clients"):
        desktop = Client("Claude Desktop")
        phone = Mobile("claude.ai, mobile app")

    with Cluster("Your computer"):
        login = Python("olat-mcp login\n(browser sign-in)")
        serve = Python("olat-mcp serve\n(stdio)")

    with Cluster("Your Google Cloud project, Zurich"):
        scheduler = Scheduler("Cloud Scheduler\nkeep-alive")
        run = Run("Cloud Run\nscales to zero")
        firestore = Firestore("Firestore\nencrypted session")
        secrets = SecretManager("Secret Manager\nkeys, owner code")

    olat = Server("OLAT\nlms.uzh.ch")

    desktop >> label("stdio") >> serve
    serve >> label("safe GETs") >> olat
    login >> label("edu-ID in your browser") >> olat
    login >> label("session, via the OS keychain") >> serve
    login >> label("session + owner code") >> run
    phone >> label("HTTPS, owner-code sign-in") >> run
    run >> firestore
    run >> secrets
    scheduler >> label("OIDC, every 15 min") >> run
    run >> label("safe GETs") >> olat
