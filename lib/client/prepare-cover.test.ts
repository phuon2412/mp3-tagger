import { afterEach, describe, expect, it, vi } from "vitest";
import { prepareCover } from "./prepare-cover";

afterEach(() => vi.unstubAllGlobals());

describe("prepareCover", () => {
  it.each([
    { width: 1200, height: 800, x: 200, y: 0, side: 800 },
    { width: 800, height: 1200, x: 0, y: 200, side: 800 },
    { width: 320, height: 320, x: 0, y: 0, side: 320 },
  ])("center-crops and resizes $width x $height art", async ({ width, height, x, y, side }) => {
    const image = { width, height, close: vi.fn() };
    const context = { drawImage: vi.fn(), imageSmoothingEnabled: false, imageSmoothingQuality: "" };
    const encoded = new Blob(["encoded image"], { type: "image/png" });
    const canvas = {
      width: 0, height: 0,
      getContext: () => context,
      toBlob: (callback: BlobCallback) => callback(encoded),
    };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(image));
    vi.stubGlobal("document", { createElement: () => canvas });

    const result = await prepareCover(new Blob(["source"]));
    expect([canvas.width, canvas.height]).toEqual([640, 640]);
    expect(context.drawImage).toHaveBeenCalledWith(image, x, y, side, side, 0, 0, 640, 640);
    expect(result).toEqual(await encoded.arrayBuffer());
    expect(image.close).toHaveBeenCalledOnce();
  });

  it("preserves an existing 640 x 640 PNG without re-encoding", async () => {
    const image = { width: 640, height: 640, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(image));
    const cover = new Blob(["original"], { type: "image/png" });
    expect(await prepareCover(cover)).toEqual(await cover.arrayBuffer());
    expect(image.close).toHaveBeenCalledOnce();
  });

  it("reports invalid images explicitly", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("decode failed")));
    await expect(prepareCover(new Blob(["invalid"]))).rejects.toThrow("could not be decoded");
  });

  it("releases the image and reports encoding failure", async () => {
    const image = { width: 800, height: 800, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue(image));
    vi.stubGlobal("document", { createElement: () => ({
      getContext: () => ({ drawImage: vi.fn() }),
      toBlob: (callback: BlobCallback) => callback(null),
    }) });
    await expect(prepareCover(new Blob(["source"]))).rejects.toThrow("could not be saved");
    expect(image.close).toHaveBeenCalledOnce();
  });
});
