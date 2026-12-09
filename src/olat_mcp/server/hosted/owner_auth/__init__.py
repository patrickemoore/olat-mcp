"""Sign-in for the hosted server with an owner code instead of a third-party account.

A tiny OAuth authorization server: clients register themselves (DCR), and every
authorization stops at a consent page that asks for the owner code. The same code lets
the student's laptop push the OLAT session. Everything is keyed from the session key.
"""

from olat_mcp.server.hosted.owner_auth.factory import build_owner_auth

__all__ = ["build_owner_auth"]
