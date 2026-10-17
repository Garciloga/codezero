import { crc32, inflateRawSync } from "node:zlib";
import { HrError, previewEmployeeCsv, HR_MAX_IMPORT_ROWS, type CsvPreview, type Employee } from "./domain.ts";

const BAD = () => { throw new HrError("HR_XLSX_INVALID"); };
function archive(input: Uint8Array): Map<string, Buffer> {
  const b = Buffer.from(input);
  if (b.length < 22 || b.length > 8_388_608) BAD();
  let tail = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--)
    if (b.readUInt32LE(i) === 0x06054b50) { tail = i; break; }
  if (tail < 0 || b.readUInt16LE(tail + 4) || b.readUInt16LE(tail + 6)) BAD();
  const count = b.readUInt16LE(tail + 10), start = b.readUInt32LE(tail + 16);
  const end = start + b.readUInt32LE(tail + 12);
  if (!count || count > 200 || count !== b.readUInt16LE(tail + 8) || end > tail) BAD();
  const map = new Map<string, Buffer>();
  let at = start, total = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || b.readUInt32LE(at) !== 0x02014b50) BAD();
    const method = b.readUInt16LE(at + 10), flags = b.readUInt16LE(at + 8);
    const expectedCrc = b.readUInt32LE(at + 16);
    const packed = b.readUInt32LE(at + 20), unpacked = b.readUInt32LE(at + 24);
    const len = b.readUInt16LE(at + 28), extra = b.readUInt16LE(at + 30), comment = b.readUInt16LE(at + 32);
    const local = b.readUInt32LE(at + 42);
    const name = b.subarray(at + 46, at + 46 + len).toString("utf8");
    if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").includes("..") ||
        map.has(name) || flags & 1 || ![0, 8].includes(method) || unpacked > 16_777_216) BAD();
    at += 46 + len + extra + comment;
    if (at > end || local + 30 > start || b.readUInt32LE(local) !== 0x04034b50 ||
        b.readUInt16LE(local + 8) !== method) BAD();
    // ZIP local and central headers must describe the same entry, including
    // encryption, data descriptors and UTF-8 metadata flags.
    if (b.readUInt16LE(local + 6) !== flags) BAD();
    if (name.endsWith("/")) continue;
    const localNameSize = b.readUInt16LE(local + 26);
    const localExtraSize = b.readUInt16LE(local + 28);
    const pos = local + 30 + localNameSize + localExtraSize;
    if (pos > start || b.subarray(local + 30, local + 30 + localNameSize).toString("utf8") !== name) BAD();
    if (pos < local || pos + packed > start) BAD();
    let decoded: Buffer;
    try {
      decoded = method === 8 ? inflateRawSync(b.subarray(pos, pos + packed), { maxOutputLength: 16_777_216 })
        : Buffer.from(b.subarray(pos, pos + packed));
    } catch { BAD(); }
    if (decoded.length !== unpacked || crc32(decoded) !== expectedCrc || (total += unpacked) > 16_777_216) BAD();
    map.set(name, decoded);
  }
  if (at !== end) BAD();
  return map;
}
function readXml(files: Map<string, Buffer>, path: string, optional = false): string {
  const data = files.get(path);
  if (!data) { if (optional) return ""; BAD(); }
  let xml: string;
  try {
    xml = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch { BAD(); }
  // Regex-based reader must reject XML constructs that can hide fake rows
  // or alternate cell content; it is intentionally stricter than generic XML.
  if (/<!DOCTYPE|<!ENTITY|<!--|<!\[CDATA\[/i.test(xml)) BAD();
  return xml;
}
function unescapeXml(value: string): string {
  // XML never permits bare ampersands or undefined entities. Keeping one
  // unexpanded can silently alter names, emails and employee identifiers.
  // Raw '<' is not legal in XML text or attribute values; escaped &lt; is.
  if (value.includes("<") || /&(?!(?:#x[0-9a-f]+|#[0-9]+|amp|quot|apos|gt|lt);)/i.test(value)) BAD();
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|quot|apos|gt|lt);/gi, (_, code: string) => {
    const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", gt: ">", lt: "<" };
    if (named[code]) return named[code];
    const n = code.startsWith("#x") ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    if (!n || n > 0x10ffff || n >= 0xd800 && n <= 0xdfff) BAD();
    return String.fromCodePoint(n);
  });
}
function attr(tag: string, key: string): string {
  const m = new RegExp("(?:^|\\s)" + key + '="([^"]*)"').exec(tag);
  return m ? unescapeXml(m[1]) : "";
}
function richText(xml: string): string {
  return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1])).join("");
}
function parseSheet(files: Map<string, Buffer>): string[][] {
  const workbook = readXml(files, "xl/workbook.xml");
  const relations = readXml(files, "xl/_rels/workbook.xml.rels");
  const sheetTag = workbook.match(/<sheet\b[^>]*\/?>/);
  if (!sheetTag) BAD();
  const rid = attr(sheetTag[0], "r:id");
  const rel = [...relations.matchAll(/<Relationship\b[^>]*\/?>/g)].find(m => attr(m[0], "Id") === rid);
  if (!rid || !rel || !attr(rel[0], "Type").endsWith("/worksheet")) BAD();
  const target = attr(rel[0], "Target");
  // Office generators may express the same worksheet as an absolute
  // package part, workbook-relative part or already xl-rooted part.
  const path = target.startsWith("/xl/") ? target.slice(1)
    : target.startsWith("xl/") ? target
    : "xl/" + target.replace(/^\//, "");
  if (!/^xl\/worksheets\/[\w.-]+\.xml$/.test(path)) BAD();
  const xml = readXml(files, path);
  if (/<(?:[A-Za-z_][\w.-]*:)?f(?:\s|\/>|>)/i.test(xml)) BAD(); // Reject formulas, including namespace-prefixed and self-closing cells.
  // Do not treat <row> tags elsewhere in the worksheet as employee data.
  // This strict reader supports exactly one normal sheetData container.
  const sheetData = [...xml.matchAll(/<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/g)];
  if (sheetData.length !== 1) BAD();
  const sheetRows = sheetData[0][1];
  const parsedRows = [...sheetRows.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)];
  // Every byte inside sheetData must be part of a real row or whitespace.
  // Do not silently skip self-closing, nested or malformed row elements.
  if (parsedRows.length > HR_MAX_IMPORT_ROWS + 1 ||
      sheetRows.replace(/<row\b[^>]*>[\s\S]*?<\/row>/g, "").trim()) BAD();
  if ([...xml.matchAll(/<row\b/g)].length !== parsedRows.length) BAD();
  const shared = [...readXml(files, "xl/sharedStrings.xml", true).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)]
    .map(m => richText(m[1]));
  const use1904 = /<workbookPr\b[^>]*date1904="(?:true|1)"/.test(workbook);
  const rows = new Map<number, string[]>();
  for (const row of parsedRows) {
    const number = Number(attr(row[1], "r"));
    if (!Number.isInteger(number) || number < 1 || number > HR_MAX_IMPORT_ROWS + 1 || rows.has(number)) BAD();
    const cells = Array(7).fill("") as string[];
    const columns = new Set<number>();
    // Skip nothing inside a row: otherwise a malformed cell can be dropped
    // without the import preview reporting its presence.
    if (row[2].replace(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g, "").trim()) BAD();
    for (const cell of row[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const location = /^([A-Z]+)(\d+)$/.exec(attr(cell[1], "r"));
      if (!location || Number(location[2]) !== number) BAD();
      const index = [...location[1]].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      if (index < 0 || index > 6 || columns.has(index)) BAD();
      columns.add(index);
      const kind = attr(cell[1], "t") || "n";
      const payload = (cell[2] || "").trim();
      // Never read the first of several conflicting cell payloads while
      // silently ignoring subsequent values or non-cell metadata.
      if (kind === "inlineStr") {
        if (payload) {
          const inline = /^<is\b[^>]*>([\s\S]*?)<\/is>$/.exec(payload);
          if (!inline) BAD();
          const residue = inline[1]
            .replace(/<r\b[^>]*>[\s\S]*?<\/r>/g, "")
            .replace(/<t\b[^>]*>[\s\S]*?<\/t>/g, "").trim();
          if (residue) BAD();
        }
      } else if (payload && !/^<v>[^<]*<\/v>$/.test(payload)) BAD();
      const raw = payload.match(/^<v>([\s\S]*?)<\/v>$/);
      let value = raw ? unescapeXml(raw[1]) : "";
      if (kind === "s") {
        if (!raw || !/^\d+$/.test(value)) BAD();
        const n = Number(value);
        if (!Number.isSafeInteger(n) || shared[n] === undefined) BAD();
        value = shared[n];
      } else if (kind === "inlineStr") value = richText(payload);
      else if (!["n", "str"].includes(kind)) BAD();
      if (index === 6 && number > 1 && kind === "n" && /^\d+$/.test(value)) {
        const serial = Number(value);
        // The 1900 calendar contains Excel's fictitious 1900-02-29
        // (serial 60). Dates before it require a different epoch offset.
        // Excel's 1904 system starts with serial 0 = 1904-01-01.
        if (!Number.isSafeInteger(serial) || serial > (use1904 ? 2957003 : 2958465) ||
            (use1904 ? serial < 0 : serial < 1 || serial === 60)) BAD();
        const epoch = use1904 ? Date.UTC(1904, 0, 1)
          : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
        value = new Date(epoch + serial * 86400000).toISOString().slice(0, 10);
      }
      cells[index] = value;
    }
    rows.set(number, cells);
  }
  if (!rows.has(1)) BAD();
  return Array.from({ length: Math.max(...rows.keys()) }, (_, i) => rows.get(i+1) ?? Array(7).fill(""));
}
export function previewEmployeeXlsx(content: Uint8Array, existing: readonly Pick<Employee, "code"|"email">[] = []): CsvPreview {
  const files = archive(content);
  if (!files.has("[Content_Types].xml")) BAD();
  const csv = parseSheet(files).map(row =>
    row.map(value => '"' + value.replace(/"/g, '""') + '"').join(",")).join("\r\n");
  return previewEmployeeCsv(csv, existing);
}
