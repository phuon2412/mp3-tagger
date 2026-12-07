"use client";

export async function prepareCover(cover: Blob): Promise<ArrayBuffer> {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(cover);
  } catch {
    throw new Error("The cover image could not be decoded. Choose a different image.");
  }

  try {
    if (image.width === 640 && image.height === 640 &&
        (cover.type === "image/png" || cover.type === "image/jpeg")) {
      return await cover.arrayBuffer();
    }

    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 640;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the cover image.");

    const side = Math.min(image.width, image.height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side, side,
      0, 0, 640, 640,
    );
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("The cover image could not be saved."));
      }, "image/png");
    });
    return await blob.arrayBuffer();
  } finally {
    image.close();
  }
}
