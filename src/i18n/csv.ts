export function csv(rows: (string | number | undefined)[][]) {
  return "\uFEFF" + rows.map(row => row.map(cell => {
    if (typeof cell === "number") return String(cell);
    const text = cell ?? "";
    const safe = /^[\t\r\n]|^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(",")).join("\r\n");
}
