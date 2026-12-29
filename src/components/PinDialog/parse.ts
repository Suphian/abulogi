import type { LatLng } from "@/domain";

const number = "([+-]?\\d{1,3}(?:\\.\\d+)?)";
const pair = new RegExp("^" + number + "\\s*,\\s*" + number + "$");

export function westernDigits(text: string) {
  return text.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16)).replaceAll("٫", ".");
}

function coordinates(match: RegExpMatchArray | null): LatLng | null {
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

export function parseMapPin(input: string): LatLng | null {
  const text = westernDigits(input.trim()).replace("،", ",");
  const direct = text.match(pair);
  if (direct) return coordinates(direct);
  try {
    const url = new URL(text);
    if (!/^https?:$/.test(url.protocol) ||
        !/^(?:www\.|maps\.)?google\.(?:com|ps|co\.il|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/i.test(url.hostname) ||
        !(url.hostname.startsWith("maps.") || /^\/maps(?:\/|$)/.test(url.pathname))) return null;
    const path = decodeURIComponent(url.pathname);
    // The marker in a place link is more precise than the viewport after @.
    const marker = path.match(new RegExp("!3d" + number + "!4d" + number + "(?=!|/|$)"));
    if (marker) return coordinates(marker);
    for (const key of ["destination", "query", "q", "ll", "center"]) {
      const value = url.searchParams.get(key);
      if (value) return coordinates(value.replace(/^loc:/, "").trim().match(pair));
    }
    const pin = path.match(new RegExp("/(?:place/|search/|@)" + number + ",\\s*" + number + "(?=[,/]|$)"));
    return coordinates(pin);
  } catch {
    return null;
  }
}
