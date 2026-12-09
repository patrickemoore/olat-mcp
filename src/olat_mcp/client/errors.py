"""Exceptions raised by the OLAT client."""


class OlatError(Exception):
    """Something went wrong talking to OLAT."""


class SessionExpiredError(OlatError):
    """The OLAT session is missing or has expired; the user has to sign in again."""


class ReadOnlyViolationError(OlatError):
    """A request was blocked because it could change something in OLAT."""


class NotFoundError(OlatError):
    """The course, node, folder or file does not exist or is not visible to the user."""
