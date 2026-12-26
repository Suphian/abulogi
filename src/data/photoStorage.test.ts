import { afterEach, describe, expect, it, vi } from "vitest";
import { photoJpeg, photoStorage, storePhoto } from "./photoStorage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("browser photo handling", () => {
  const image = new File(["source"], "picture.jpg", { type: "image/jpeg" });

  it.each([[4032, 3024, 1280, 960], [3000, 4000, 960, 1280], [80, 50, 80, 50]])(
    "redraws %i by %i through a bounded JPEG canvas", async (width, height, outWidth, outHeight) => {
      const drawImage = vi.fn();
      const jpeg = new Blob(["re-encoded"], { type: "image/jpeg" });
      const toBlob = vi.fn((done: BlobCallback) => done(jpeg));
      const canvas = { width: 0, height: 0, getContext: () => ({ drawImage }), toBlob };
      const release = vi.spyOn(URL, "revokeObjectURL");
      vi.stubGlobal("document", { createElement: () => canvas });
      vi.stubGlobal("Image", class {
        naturalWidth = width;
        naturalHeight = height;
        decode = () => Promise.resolve();
      });
      expect(await photoJpeg(image)).toBe(jpeg);
      expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, outWidth, outHeight);
      expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.75);
      expect(release).toHaveBeenCalledOnce();
    });

  it("refuses non-images, empty pictures and failed decodes and releases object URLs", async () => {
    const release = vi.spyOn(URL, "revokeObjectURL");
    await expect(photoJpeg(new File(["text"], "notes.txt", { type: "text/plain" }))).rejects.toThrow();
    await expect(photoJpeg(new File([], "empty.png", { type: "image/png" }))).rejects.toThrow();
    vi.stubGlobal("document", { createElement: () => ({}) });
    vi.stubGlobal("Image", class { decode = () => Promise.reject(new Error("bad file")); });
    await expect(photoJpeg(image)).rejects.toThrow("bad file");
    expect(release).toHaveBeenCalledOnce();
  });

  it("never attaches on a failed IndexedDB write and cleans up after a refused command", async () => {
    const add = vi.spyOn(photoStorage, "add").mockRejectedValueOnce(new Error("quota")).mockResolvedValueOnce("id");
    const remove = vi.spyOn(photoStorage, "remove").mockResolvedValue(undefined);
    const attach = vi.fn(() => false);
    await expect(storePhoto("id", image, attach)).rejects.toThrow("quota");
    expect(attach).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(await storePhoto("id", image, attach)).toBe(false);
    expect(add).toHaveBeenCalledTimes(2);
    expect(attach).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledWith("id");
  });
});
