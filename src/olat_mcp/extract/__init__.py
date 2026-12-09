"""Text from course files (PDF, PowerPoint, Word, plain text), read in memory, never saved.

>>> doc = extract("week1.pdf", data)
>>> doc.sections[0].splitlines()[0]
'## Page 1'
"""

from olat_mcp.extract.formats import Extracted, extract
from olat_mcp.extract.pages import paginate

__all__ = ["Extracted", "extract", "paginate"]
