"""search and fetch: the tool pair ChatGPT's deep research and company knowledge call.

OpenAI's contract: ``search(query)`` returns ``{"results": [{id, title, url}]}`` and
``fetch(id)`` returns ``{id, title, text, url, metadata}``. A non-empty ``url`` lets
ChatGPT cite the OLAT page. Other clients can use the pair too.
"""
