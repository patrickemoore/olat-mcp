/** Small Office, PDF and notebook files built in memory for the extract tests. */
import { strToU8, zipSync } from "fflate";

const encoder = new TextEncoder();

/** A zip package with the given text parts, deflated unless ``stored``. */
export function pack(parts: Record<string, string>, stored = false): Uint8Array {
  const files = Object.fromEntries(Object.entries(parts).map(([n, t]) => [n, strToU8(t)]));
  return zipSync(files, { level: stored ? 0 : 6 });
}

function paragraph(ns: string, text: string): string {
  return `<${ns}:p><${ns}:r><${ns}:t>${text}</${ns}:t></${ns}:r></${ns}:p>`;
}

/** A .pptx skeleton with the given lines on each slide. */
export function pptx(slides: string[][]): Uint8Array {
  const parts: Record<string, string> = { "[Content_Types].xml": "<Types/>" };
  slides.forEach((lines, i) => {
    const body = lines.map((line) => paragraph("a", line)).join("");
    parts[`ppt/slides/slide${i + 1}.xml`] = `<p:sld><p:txBody>${body}</p:txBody></p:sld>`;
  });
  return pack(parts, true);
}

/** A .docx skeleton with the given paragraphs. */
export function docx(paragraphs: string[]): Uint8Array {
  const body = `${paragraphs.map((p) => paragraph("w", p)).join("")}<w:p/>`;
  return pack({ "word/document.xml": `<w:document><w:body>${body}</w:body></w:document>` }, true);
}

/** A one-sheet .xlsx: the first column as shared strings, the rest inline or numbers. */
export function xlsx(rows: string[][]): Uint8Array {
  const cells = rows.map((row, i) => {
    const rest = row.slice(1).map(xlsxCell).join("");
    return `<row r="${i + 1}"><c r="A${i + 1}" t="s"><v>${i}</v></c>${rest}</row>`;
  });
  const strings = rows.map((row) => `<si><r><t>${row[0]}</t></r></si>`).join("");
  return pack({
    "xl/sharedStrings.xml": `<sst>${strings}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${cells.join("")}</sheetData></worksheet>`,
  });
}

function xlsxCell(value: string): string {
  if (/^\d+$/.test(value)) {
    return `<c><v>${value}</v></c>`;
  }
  return value ? `<c t="inlineStr"><is><t>${value}</t></is></c>` : "<c/>";
}

/** A valid PDF with the given lines of Helvetica text on each page. */
export function pdf(pages: string[][]): Uint8Array {
  const kids = pages.map((_, i) => `${3 + 2 * i} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
  ];
  const font = 3 + 2 * pages.length;
  pages.forEach((lines, i) => {
    const shown = lines.map((line) => `(${line}) Tj T*`).join(" ");
    const stream = `BT /F1 12 Tf 14 TL 72 720 Td ${shown} ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${4 + 2 * i} 0 R ` +
        `/Resources << /Font << /F1 ${font} 0 R >> >> >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  return encoder.encode(pdfFile(objects));
}

function pdfFile(objects: string[]): string {
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  return `${out}startxref\n${xref}\n%%EOF\n`;
}

/** UTF-8 bytes of ``text``. */
export function bytes(text: string): Uint8Array {
  return encoder.encode(text);
}
