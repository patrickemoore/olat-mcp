"""The release that setup deploys: the one this copy of olat-mcp was installed from.

The image, the OpenTofu configuration and the printed commands all name the same version,
so one ``uvx olat-mcp setup`` run never mixes code from two releases.
"""

from __future__ import annotations

from olat_mcp import __version__

VERSION = __version__
ARCHIVE = f"https://github.com/patrickemoore/olat-mcp/archive/refs/tags/v{VERSION}.tar.gz"
