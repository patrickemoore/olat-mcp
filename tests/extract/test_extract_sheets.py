import zipfile
from io import BytesIO

import samples

from olat_mcp.extract import extract


def test_xlsx_rows_with_shared_inline_and_numbers() -> None:
    data = samples.xlsx([["casa", "house", "", "3"], ["a &amp; b"]])
    assert extract("v.xlsx", data).sections == ["## Sheet 1\n\ncasa\thouse\t\t3\na & b"]


def test_xlsx_without_shared_strings_and_with_odd_cells() -> None:
    row = '<row r="1"><c t="s"><v>7</v></c><c t="n"></c><c><v>2</v></c></row><row r="2"><c/></row>'
    out = BytesIO()
    with zipfile.ZipFile(out, "w") as pack:
        pack.writestr("xl/worksheets/sheet1.xml", f"<sheetData>{row}</sheetData>")
    assert extract("v.xlsx", out.getvalue()).sections == ["## Sheet 1\n\n7\t\t2"]
