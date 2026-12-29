// A pickup QR contains the full parcel ID alone. Never navigate to scanned URLs.
export function parcelId(value: string) {
  const id = value.trim().toUpperCase();
  return /^ABU-\d+$/.test(id) ? id : undefined;
}

export function detectedQr(codes: { format: string; rawValue: string }[]) {
  return codes.length === 1 && codes[0].format === "qr_code" ? parcelId(codes[0].rawValue) : undefined;
}

export async function readQr({ data, width, height }: Pick<ImageData, "data" | "width" | "height">) {
  const { default: decode } = await import("jsqr");
  const options = { inversionAttempts: "dontInvert" } as const;
  const result = decode(data, width, height, options);
  if (!result) return;
  const id = parcelId(result.data);
  if (!id) return;

  // jsQR returns its first match. Blank that area in a copy and reject a
  // second readable code rather than choosing a parcel for the driver.
  const { topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner } = result.location;
  const corners = [topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner];
  const xs = corners.map(point => point.x), ys = corners.map(point => point.y);
  const startX = Math.max(0, Math.floor(Math.min(...xs)));
  const endX = Math.min(width, Math.ceil(Math.max(...xs)));
  const startY = Math.max(0, Math.floor(Math.min(...ys)));
  const endY = Math.min(height, Math.ceil(Math.max(...ys)));
  const rest = data.slice();
  for (let y = startY; y < endY; y++) rest.fill(255, 4 * (y * width + startX), 4 * (y * width + endX));
  return decode(rest, width, height, options) ? undefined : id;
}
