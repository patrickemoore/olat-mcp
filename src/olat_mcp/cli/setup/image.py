"""The exact image to deploy: today's ``:main`` on ghcr.io, by digest.

Cloud Run pulls through an Artifact Registry remote repository, which keeps serving the
``:main`` it cached first. Deploying by digest makes every setup run roll out the newest image.
"""

from __future__ import annotations

import json
import urllib.request

REPOSITORY = "patrickemoore/olat-mcp"
TAG = "main"
MANIFESTS = (
    "application/vnd.oci.image.index.v1+json, "
    "application/vnd.docker.distribution.manifest.list.v2+json, "
    "application/vnd.oci.image.manifest.v1+json, "
    "application/vnd.docker.distribution.manifest.v2+json"
)


def latest() -> str:
    """``REPOSITORY@sha256:...`` for the current ``TAG``; raises ``OSError`` when offline."""
    url = f"https://ghcr.io/token?scope=repository:{REPOSITORY}:pull"
    with urllib.request.urlopen(url, timeout=30) as response:
        token = json.load(response)["token"]
    headers = {"Authorization": f"Bearer {token}", "Accept": MANIFESTS}
    manifest = f"https://ghcr.io/v2/{REPOSITORY}/manifests/{TAG}"
    request = urllib.request.Request(manifest, headers=headers, method="HEAD")
    with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310
        digest = str(response.headers["Docker-Content-Digest"])
    return f"{REPOSITORY}@{digest}"
