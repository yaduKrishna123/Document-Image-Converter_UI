export type DocumentType =
  | "photograph"
  | "signature"
  | "left-thumb"
  | "declaration";

export interface DocumentPreset {
  id: DocumentType;
  title: string;
  width: number;
  height: number;
  minimumKb: number;
  maximumKb: number;
  outputName: string;
  description: string;
  cleanup: boolean;
  colourMode: string;
}

export interface CropAreaPercent {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageAdjustments {
  crop: CropAreaPercent | null;
  rotation: number;
  brightness: number;
  contrast: number;
  cleanup: number;
  auto_trim: boolean;
}

export interface LoadedImage {
  sourceId: string;
  name: string;
  previewUrl: string;
  width: number;
  height: number;
}

export type ValidationStatus = "valid" | "needs_adjustment" | "failed";

export interface ValidationCheck {
  label: string;
  status: ValidationStatus;
  detail: string;
  hint: string | null;
}

export interface ConversionResult {
  resultId: string;
  outputName: string;
  previewUrl: string;
  width: number;
  height: number;
  dpi: number | null;
  fileSizeBytes: number;
  quality: number;
  checks: ValidationCheck[];
  allValid: boolean;
}
