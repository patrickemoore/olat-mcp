"""OLAT's personal token feeds: subscription news (RSS) and calendar (iCal).

Both are plain URLs with a secret token in the path and work without a session, so they
keep answering after the session expires. The URLs are secrets: store them like one.
"""
