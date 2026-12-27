import { code39 } from "@/components/code39";

const characters = new Map(Object.entries(code39).map(([letter, pattern]) => [pattern, letter]));

// A camera code must contain the full printed ID. Ignore numeric product
// barcodes, tracking URLs, and other codes that may share the package.
export function printedId(value: string) {
  const id = value.trim().toUpperCase();
  return /^ABU-\d+$/.test(id) ? id : undefined;
}

// Decode a scan line as alternating lengths of white and black runs.
// Estimate widths per character to tolerate perspective and print scale.
function readRuns(runs: number[]) {
  for (let start = 1; start + 69 < runs.length; start += 2) {
    if (runs[start - 1] < 4 * runs[start]) continue;
    let id = "";
    for (let i = start; i + 9 < runs.length; i += 10) {
      const widths = runs.slice(i, i + 9);
      const sorted = [...widths].sort((a, b) => a - b);
      if (sorted[6] < 1.3 * sorted[5] || sorted[8] > 5 * sorted[2]) break;
      const pattern = widths.map(width => width >= sorted[6] ? "w" : "n").join("");
      const char = characters.get(pattern);
      if (i === start) {
        if (char !== "*") break;
      } else if (char === "*") {
        if (runs[i + 9] >= 4 * sorted[2]) return printedId(id);
        break;
      } else if (char) id += char;
      else break;
    }
  }
}

function readLine(pixels: Uint8ClampedArray, start: number, stride: number, length: number) {
  const line = new Uint8Array(length);
  let min = 255, max = 0;
  for (let i = 0, offset = start; i < length; i++, offset += stride) {
    const value = pixels[offset + 1];
    line[i] = value;
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  if (max - min < 40) return;
  const midpoint = (max + min) / 2;
  const runs = [0];
  for (const value of line) {
    const black = value < midpoint;
    if (black === (runs.length % 2 === 1)) runs.push(1);
    else runs[runs.length - 1]++;
  }
  if (runs.length % 2 === 0) runs.push(0);
  return readRuns(runs) ?? readRuns(runs.reverse());
}

// Sample both axes for landscape, portrait, and upside-down labels.
export function scanBars({ data, width, height }: Pick<ImageData, "data" | "width" | "height">) {
  for (let i = 1; i < 48; i++) {
    const y = Math.floor(height * i / 48);
    const x = Math.floor(width * i / 48);
    const id = readLine(data, 4 * y * width, 4, width) ?? readLine(data, 4 * x, 4 * width, height);
    if (id) return id;
  }
}
