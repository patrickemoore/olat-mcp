"""The exact image to deploy: this release's tag on ghcr.io, by digest.

Cloud Run pulls through an Artifact Registry remote repository, which keeps serving whatever
it cached first for a tag. Deploying by digest rolls out exactly the published image.
"""

from __future__ import annotations

import json
import urllib.request

from olat_mcp.cli.setup.release import VERSION

REPOSITORY = "patrickemoore/olat-mcp"
TAG = VERSION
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


def tagged() -> str:
    """``REPOSITORY:TAG``, deployed when ghcr.io cannot be reached for the digest."""
    return f"{REPOSITORY}:{TAG}"
