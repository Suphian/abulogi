import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { csvRecords } from "@/domain/carrier";
import { maxOrders } from "@/domain/orders";

export type SheetRow = { line: number; fields: string[]; bad?: boolean };

function requireValid(ok: unknown): asserts ok {
  if (!ok) throw new Error("Invalid workbook");
}

function xml(bytes: Uint8Array) {
  requireValid(bytes);
  const source = strFromU8(bytes);
  requireValid(!/<!DOCTYPE|<!ENTITY/i.test(source));
  const tree = new DOMParser().parseFromString(source, "application/xml");
  requireValid(!tree.querySelector("parsererror"));
  return tree;
}

function elements(parent: Element | Document, tag: string) {
  return Array.from(parent.getElementsByTagNameNS("*", tag));
}

function text(parent: Element) {
  return elements(parent, "t").map(t => t.textContent).join("");
}

// Read only the values of the first worksheet. Never evaluate formulas, load
// links, or unzip pictures, macros or other workbook content.
function excel(data: Uint8Array) {
  let budget = 4 * 1024 * 1024;
  const files = unzipSync(data, { filter(entry) {
    if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(entry.name)) return false;
    budget -= entry.originalSize;
    requireValid(budget >= 0);
    return true;
  } });
  const strings = files["xl/sharedStrings.xml"];
  const pool = strings ? elements(xml(strings), "si").map(text) : [];
  const sheet = xml(files["xl/worksheets/sheet1.xml"]);
  requireValid(!elements(sheet, "f").length);
  const rows: SheetRow[] = [];
  for (const row of elements(sheet, "row")) {
    const fields: string[] = [];
    const line = Number(row.getAttribute("r") ?? rows.length + 1);
    requireValid(Number.isSafeInteger(line) && line > (rows.at(-1)?.line ?? 0));
    for (const cell of elements(row, "c")) {
      const ref = cell.getAttribute("r");
      const type = cell.getAttribute("t");
      const value = elements(cell, "v")[0]?.textContent ?? "";
      const content = type === "inlineStr" ? text(cell) : type === "s" ? pool[Number(value)] : value;
      requireValid(typeof content === "string" && type !== "e");
      if (!content.trim()) continue;
      requireValid(!ref || /^[A-Z]\d+$/.test(ref));
      const index = ref ? ref.charCodeAt(0) - 65 : fields.length;
      requireValid(fields[index] === undefined);
      fields[index] = content.trim();
    }
    if (fields.length) rows.push({ line, fields });
  }
  return rows;
}

export async function readWorkbook(file: File): Promise<SheetRow[]> {
  requireValid(file.size <= 2 * 1024 * 1024 && /\.(xlsx|csv)$/i.test(file.name));
  const rows = /\.xlsx$/i.test(file.name) ? excel(new Uint8Array(await file.arrayBuffer()))
    : csvRecords((await file.text()).replace(/^\uFEFF/, ""));
  requireValid(rows.length <= maxOrders + 1);
  return rows;
}

const ns = "http://schemas.openxmlformats.org/";
const main = ns + "spreadsheetml/2006/main";
const rel = ns + "officeDocument/2006/relationships";
const kind = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function worksheet(rows: string[][], rtl: boolean) {
  const cells = rows.map((row, i) => '<row r="' + (i + 1) + '">' + row.map((s, j) =>
    '<c t="inlineStr" r="' + String.fromCharCode(65 + j) + (i + 1) + '"><is><t>' + escape(s) +
    '</t></is></c>').join("") + '</row>').join("");
  return strToU8('<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0" rightToLeft="' +
    Number(rtl) + '"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>' +
    '<cols><col min="1" max="' + rows[0].length + '" width="22" customWidth="1"/></cols><sheetData>' +
    cells + '</sheetData></worksheet>');
}

export function workbook(names: string[], columns: string[], options: string[][], rtl: boolean) {
  function links(paths: string[], type: string) {
    return strToU8('<Relationships xmlns="' + ns + 'package/2006/relationships">' + paths.map((path, i) =>
      '<Relationship Id="rId' + (i + 1) + '" Type="' + rel + '/' + type + '" Target="' + path + '"/>').join("")
      + '</Relationships>');
  }
  const sheets = names.map((_, i) => "worksheets/sheet" + (i + 1) + ".xml");
  const bytes = zipSync({
    "[Content_Types].xml": strToU8('<Types xmlns="' + ns + 'package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + kind + 'sheet.main+xml"/>' +
      sheets.map(path => '<Override PartName="/xl/' + path + '" ContentType="' + kind + 'worksheet+xml"/>').join("") + '</Types>'),
    "_rels/.rels": links(["xl/workbook.xml"], "officeDocument"),
    "xl/workbook.xml": strToU8('<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets>' +
      names.map((name, i) => '<sheet name="' + escape(name) + '" sheetId="' + (i + 1) +
        '" r:id="rId' + (i + 1) + '"/>').join("") + '</sheets></workbook>'),
    "xl/_rels/workbook.xml.rels": links(sheets, "worksheet"),
    "xl/worksheets/sheet1.xml": worksheet([columns], rtl),
    "xl/worksheets/sheet2.xml": worksheet(options, rtl),
  });
  const link = document.createElement("a");
  link.download = "AbuLogi.xlsx";
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: kind + "sheet" }));
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
