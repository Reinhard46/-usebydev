export type BriefImage = {
  id: string;
  name: string;
  src: string;
};

export const referencePhotoLimit = 15;

function encodeImage(name: string, source: CanvasImageSource, width: number, height: number): BriefImage {
  const scale = Math.min(1, 1152 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image canvas is unavailable.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { id: crypto.randomUUID(), name, src: canvas.toDataURL("image/jpeg", 0.8) };
}

export async function readBriefImage(file: File): Promise<BriefImage> {
  const bitmap = await createImageBitmap(file);
  try {
    return encodeImage(file.name, bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}

export async function captureBriefImage(): Promise<BriefImage> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
    if (!video.videoWidth || !video.videoHeight) throw new Error("No screenshot frame is available.");
    return encodeImage("Screenshot", video, video.videoWidth, video.videoHeight);
  } finally {
    stream.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
  }
}
