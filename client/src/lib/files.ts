const CLIENT_IMAGE_LIMIT_BYTES = 8 * 1024 * 1024;
const ANALYSIS_IMAGE_TARGET_BYTES = 2 * 1024 * 1024;
const ANALYSIS_IMAGE_MAX_DIMENSION = 2048;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function readDataUrl(file: Blob): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const [header, base64] = dataUrl.split(",", 2);
      const mimeType = header.match(/^data:([^;]+);base64$/)?.[1];
      if (!base64 || !mimeType) {
        reject(new Error("image_read_failed"));
        return;
      }
      resolve({ base64, mimeType });
    };
    reader.onerror = () => reject(new Error("image_read_failed"));
    reader.readAsDataURL(file);
  });
}

async function compactForAnalysis(file: File): Promise<Blob> {
  if (file.size <= ANALYSIS_IMAGE_TARGET_BYTES) return file;
  if (typeof document === "undefined") return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const scale = Math.min(
      1,
      ANALYSIS_IMAGE_MAX_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight)
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const compact = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, "image/jpeg", 0.82)
    );
    return compact && compact.size < file.size ? compact : file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function readImageAsBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("unsupported_image_type");
  }
  if (file.size <= 0 || file.size > CLIENT_IMAGE_LIMIT_BYTES) {
    throw new Error("image_size_invalid");
  }

  const compact = await compactForAnalysis(file);
  const result = await readDataUrl(compact);
  if (compact.size > ANALYSIS_IMAGE_TARGET_BYTES) {
    throw new Error("image_compression_failed");
  }
  return result;
}
