export function websiteFavicon(value: unknown) {
  if (typeof value === "string" && value.length <= 32 * 1024 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
}

export async function createWebsiteFavicon(file: File) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a PNG, JPEG or WebP image under 5 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const size = 64;
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The favicon could not be created.");
    const scale = size / Math.max(image.width, image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    const favicon = websiteFavicon(canvas.toDataURL());
    if (!favicon) throw new Error("The favicon could not be created.");
    return favicon;
  } finally {
    image.close();
  }
}
