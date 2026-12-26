import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { expect, it } from "vitest";
import manifest from "@/app/manifest";

it("serves the scalable tab icon and the same opaque Apple icon at both paths", async () => {
  const svg = await sharp("src/app/icon.svg").metadata();
  expect(svg).toMatchObject({ format: "svg", width: 600, height: 600 });

  const apple = readFileSync("src/app/apple-icon.png");
  expect(await sharp(apple).metadata()).toMatchObject({ format: "png", width: 180, height: 180 });
  expect((await sharp(apple).stats()).isOpaque).toBe(true);
  expect(readFileSync("public/apple-touch-icon.png").equals(apple)).toBe(true);
});

it("embeds 16, 32 and 48 pixel images in the favicon", async () => {
  const ico = readFileSync("src/app/favicon.ico");
  expect(ico.readUInt16LE(2)).toBe(1);
  expect(ico.readUInt16LE(4)).toBe(3);
  // Each 16-byte ICO directory entry points to an embedded PNG.
  for (const [index, size] of [16, 32, 48].entries()) {
    const entry = 6 + 16 * index;
    expect([ico[entry], ico[entry + 1]]).toEqual([size, size]);
    const offset = ico.readUInt32LE(entry + 12);
    const frame = ico.subarray(offset, offset + ico.readUInt32LE(entry + 8));
    expect(await sharp(frame).metadata()).toMatchObject({ width: size, height: size });
  }
});

it("matches manifest sizes and changes each URL when its image changes", async () => {
  const icons = manifest().icons ?? [];
  expect(icons.map(icon => [icon.sizes, icon.purpose ?? "any"])).toEqual([
    ["192x192", "any"], ["512x512", "any"], ["512x512", "maskable"],
  ]);
  for (const { src, sizes, type, purpose } of icons) {
    const file = readFileSync("public" + src);
    const hash = createHash("sha256").update(file).digest("hex").slice(0, 10);
    expect(src).toContain(`-${hash}.png`);
    const { format, width, height } = await sharp(file).metadata();
    expect(type).toBe(`image/${format}`);
    expect(sizes).toBe(`${width}x${height}`);
    if (purpose === "maskable") expect((await sharp(file).stats()).isOpaque).toBe(true);
  }
});
