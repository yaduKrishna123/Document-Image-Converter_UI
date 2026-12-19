import type {
  ConversionResult,
  DocumentPreset,
  DocumentType,
  ImageAdjustments,
  LoadedImage,
} from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { detail?: string };
      if (data.detail) message = data.detail;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function fetchPresets(): Promise<DocumentPreset[]> {
  const res = await fetch(`${API_BASE}/api/presets`);
  return handleResponse<DocumentPreset[]>(res);
}

export async function uploadImageFile(file: File): Promise<LoadedImage> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/api/upload`, {
    method: "POST",
    body: formData,
  });
  return handleResponse<LoadedImage>(res);
}

export async function fetchPreview(
  sourceId: string,
  documentType: DocumentType,
  adjustments: ImageAdjustments,
): Promise<string> {
  const res = await fetch(`${API_BASE}/api/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sourceId, documentType, adjustments }),
  });
  const data = await handleResponse<{ previewUrl: string }>(res);
  return data.previewUrl;
}

export async function convertDocumentImage(
  sourceId: string,
  documentType: DocumentType,
  adjustments: ImageAdjustments,
): Promise<ConversionResult> {
  const res = await fetch(`${API_BASE}/api/convert`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sourceId, documentType, adjustments }),
  });
  return handleResponse<ConversionResult>(res);
}

export function getDownloadUrl(resultId: string): string {
  return `${API_BASE}/api/download/${encodeURIComponent(resultId)}`;
}

export async function disposeSession(sourceId: string): Promise<void> {
  await fetch(`${API_BASE}/api/session/${encodeURIComponent(sourceId)}`, {
    method: "DELETE",
  }).catch(() => undefined);
}
