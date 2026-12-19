import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Contrast,
  Crop,
  Download,
  FileCheck2,
  FileText,
  Fingerprint,
  Image as ImageIcon,
  Moon,
  PenTool,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  UploadCloud,
  XCircle,
  ZoomIn,
} from "lucide-react";
import {
  convertDocumentImage,
  disposeSession,
  fetchPresets,
  fetchPreview,
  getDownloadUrl,
  uploadImageFile,
} from "./api";
import { ServerProgressBar } from "./components/ServerProgressBar";
import type {
  ConversionResult,
  CropAreaPercent,
  DocumentPreset,
  DocumentType,
  ImageAdjustments,
  LoadedImage,
  ValidationStatus,
} from "./types";

const FALLBACK_PRESETS: DocumentPreset[] = [
  {
    id: "photograph",
    title: "Photograph",
    width: 200,
    height: 230,
    minimumKb: 20,
    maximumKb: 50,
    outputName: "photograph.jpg",
    description: "Recent colour passport photograph on a light-coloured or white background.",
    cleanup: false,
    colourMode: "True Colour",
  },
  {
    id: "signature",
    title: "Signature",
    width: 140,
    height: 60,
    minimumKb: 10,
    maximumKb: 20,
    outputName: "signature.jpg",
    description: "Black-ink signature on pure white background; preserves every stroke.",
    cleanup: true,
    colourMode: "Black ink on white",
  },
  {
    id: "left-thumb",
    title: "Left Thumb Impression",
    width: 240,
    height: 240,
    minimumKb: 20,
    maximumKb: 50,
    outputName: "left_thumb.jpg",
    description: "Clear left thumb impression on white paper; preserves fingerprint ridges.",
    cleanup: true,
    colourMode: "White background",
  },
  {
    id: "declaration",
    title: "Handwritten Declaration",
    width: 800,
    height: 400,
    minimumKb: 50,
    maximumKb: 100,
    outputName: "declaration.jpg",
    description: "Handwritten declaration in black ink on white paper.",
    cleanup: true,
    colourMode: "Black ink on white",
  },
];

function defaultAdjustments(): ImageAdjustments {
  return {
    crop: null,
    rotation: 0,
    brightness: 0,
    contrast: 0,
    cleanup: 0,
    auto_trim: false,
  };
}

function statusLabel(status: ValidationStatus): string {
  if (status === "valid") return "Valid";
  if (status === "needs_adjustment") return "Needs adjustment";
  return "Failed";
}

function PresetIcon({ id, size = 22 }: { id: DocumentType; size?: number }) {
  if (id === "photograph") return <Camera size={size} />;
  if (id === "signature") return <PenTool size={size} />;
  if (id === "left-thumb") return <Fingerprint size={size} />;
  return <FileText size={size} />;
}

function StatusIcon({ status }: { status: ValidationStatus }) {
  if (status === "valid") return <CheckCircle2 size={13} />;
  if (status === "needs_adjustment") return <AlertTriangle size={13} />;
  return <XCircle size={13} />;
}

type ThemeMode = "light" | "dark";

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem("dic-theme");
    if (saved === "light" || saved === "dark") return saved;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) return "dark";
  } catch {
    // ignore storage access errors
  }
  return "light";
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [presets, setPresets] = useState<DocumentPreset[]>(FALLBACK_PRESETS);
  const [selectedPreset, setSelectedPreset] = useState<DocumentPreset | null>(null);
  const [loadedImage, setLoadedImage] = useState<LoadedImage | null>(null);
  const [adjustments, setAdjustments] = useState<ImageAdjustments>(defaultAdjustments);

  const [cropPos, setCropPos] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [baseRotation, setBaseRotation] = useState(0);
  const [fineTilt, setFineTilt] = useState(0);

  const [afterPreviewUrl, setAfterPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [converting, setConverting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [userConfirmed, setUserConfirmed] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("dic-theme", theme);
    } catch {
      // ignore storage access errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === "light" ? "dark" : "light"));

  const themeToggleButton = (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggleTheme}
      aria-label={theme === "light" ? "Switch to Night mode" : "Switch to Day mode"}
      title={theme === "light" ? "Switch to Night mode" : "Switch to Day mode"}
    >
      {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
      <span>{theme === "light" ? "Night" : "Day"}</span>
    </button>
  );

  useEffect(() => {
    fetchPresets()
      .then((list) => {
        if (list.length > 0) setPresets(list);
      })
      .catch(() => {
        // Keep fallback presets if backend is still waking up
      });
  }, []);

  const totalRotation = useMemo(() => baseRotation + fineTilt, [baseRotation, fineTilt]);

  useEffect(() => {
    setAdjustments((prev) => ({ ...prev, rotation: totalRotation }));
  }, [totalRotation]);

  useEffect(() => {
    if (!loadedImage || !selectedPreset) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setPreviewLoading(true);
      fetchPreview(loadedImage.sourceId, selectedPreset.id, adjustments)
        .then((url) => {
          if (!cancelled) setAfterPreviewUrl(url);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setPreviewLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [loadedImage, selectedPreset, adjustments]);

  const resetWorkspaceState = useCallback(() => {
    if (loadedImage) {
      void disposeSession(loadedImage.sourceId);
    }
    setLoadedImage(null);
    setAfterPreviewUrl(null);
    setResult(null);
    setUserConfirmed(false);
    setError(null);
    setCropPos({ x: 0, y: 0 });
    setZoom(1);
    setBaseRotation(0);
    setFineTilt(0);
    setAdjustments(defaultAdjustments());
  }, [loadedImage]);

  const handleSelectPreset = (preset: DocumentPreset) => {
    resetWorkspaceState();
    setSelectedPreset(preset);
  };

  const handleBackToPresets = () => {
    resetWorkspaceState();
    setSelectedPreset(null);
  };

  const handleUploadFile = async (file: File) => {
    setError(null);
    setResult(null);
    setUserConfirmed(false);
    setUploading(true);
    try {
      if (loadedImage) {
        void disposeSession(loadedImage.sourceId);
      }
      const uploaded = await uploadImageFile(file);
      setLoadedImage(uploaded);
      setCropPos({ x: 0, y: 0 });
      setZoom(1);
      setBaseRotation(0);
      setFineTilt(0);
      setAdjustments(defaultAdjustments());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };

  const onCropComplete = useCallback((croppedArea: Area) => {
    const crop: CropAreaPercent = {
      x: Math.max(0, croppedArea.x),
      y: Math.max(0, croppedArea.y),
      width: Math.min(100, Math.max(0.1, croppedArea.width)),
      height: Math.min(100, Math.max(0.1, croppedArea.height)),
    };
    setAdjustments((prev) => ({ ...prev, crop }));
    setResult(null);
    setUserConfirmed(false);
  }, []);

  const handleConvert = async () => {
    if (!loadedImage || !selectedPreset) return;
    setError(null);
    setConverting(true);
    setUserConfirmed(false);
    try {
      const converted = await convertDocumentImage(
        loadedImage.sourceId,
        selectedPreset.id,
        adjustments,
      );
      setResult(converted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setConverting(false);
    }
  };

  const handleDownload = async () => {
    if (!result) return;
    const url = getDownloadUrl(result.resultId);

    const win = window as Window & {
      showSaveFilePicker?: (opts: {
        suggestedName: string;
        types: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<{
        createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
      }>;
    };

    if (win.showSaveFilePicker) {
      try {
        const res = await fetch(url);
        const blob = await res.blob();
        const handle = await win.showSaveFilePicker({
          suggestedName: result.outputName,
          types: [{ description: "JPEG Image", accept: { "image/jpeg": [".jpg", ".jpeg"] } }],
        });
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
      }
    }

    const link = document.createElement("a");
    link.href = url;
    link.download = result.outputName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const serverBusy = uploading || converting || previewLoading;
  const serverTaskLabel = uploading
    ? "Uploading and preparing image..."
    : converting
      ? "Converting, embedding 200 DPI, and validating file size..."
      : "Updating processed preview...";

  const footer = (
    <footer className="app-footer">
      © {new Date().getFullYear()} Document Image Converter · Developed and created by{" "}
      <strong>Yadu Krishnan M</strong>
    </footer>
  );

  if (!selectedPreset) {
    return (
      <div className="page-wrapper">
        <div className="app-shell">
          <header className="topbar">
            <div className="brand-wrap">
              <div className="brand-logo">
                <FileCheck2 size={24} />
              </div>
              <div className="brand">
                <h1>Document Image Converter</h1>
                <p>
                  Prepare compliant photographs, signatures, left thumb impressions, and
                  handwritten declarations with exact dimensions, 200 DPI metadata, and verified
                  file sizes.
                </p>
              </div>
            </div>
            {themeToggleButton}
          </header>

          <div className="preset-grid">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="preset-card"
                onClick={() => handleSelectPreset(preset)}
              >
                <div className="preset-card-top">
                  <div className="preset-icon">
                    <PresetIcon id={preset.id} />
                  </div>
                  <ArrowRight size={18} className="preset-arrow" />
                </div>
                <h2>{preset.title}</h2>
                <p>{preset.description}</p>
                <div className="spec-row">
                  <span className="pill accent">
                    {preset.width} × {preset.height} px
                  </span>
                  <span className="pill">
                    {preset.minimumKb}–{preset.maximumKb} KB
                  </span>
                  <span className="pill">JPEG · 200 DPI</span>
                </div>
              </button>
            ))}
          </div>
        </div>
        {footer}
      </div>
    );
  }

  const aspect = selectedPreset.width / selectedPreset.height;

  return (
    <div className="page-wrapper">
      <div className="app-shell">
        <div className="workspace-header">
          <div className="workspace-title">
            <button type="button" className="btn" onClick={handleBackToPresets}>
              <ArrowLeft size={16} />
              All Presets
            </button>
            <div className="preset-icon" style={{ width: 38, height: 38 }}>
              <PresetIcon id={selectedPreset.id} size={19} />
            </div>
            <h2>{selectedPreset.title}</h2>
          </div>
          <div className="workspace-header-right">
            <div className="spec-row">
              <span className="pill accent">
                {selectedPreset.width} × {selectedPreset.height} px
              </span>
              <span className="pill">
                {selectedPreset.minimumKb}–{selectedPreset.maximumKb} KB
              </span>
              <span className="pill">200 DPI · JPEG</span>
              <span className="pill">{selectedPreset.outputName}</span>
            </div>
            {themeToggleButton}
          </div>
        </div>

        <div className="stepper">
          <span className={`step-chip ${loadedImage ? "done" : "active"}`}>
            <UploadCloud size={15} /> 1. Upload Image
          </span>
          <span className={`step-chip ${result ? "done" : loadedImage ? "active" : ""}`}>
            <Crop size={15} /> 2. Crop &amp; Adjust
          </span>
          <span className={`step-chip ${result?.allValid && userConfirmed ? "done" : result ? "active" : ""}`}>
            <FileCheck2 size={15} /> 3. Convert &amp; Save
          </span>
        </div>

        <ServerProgressBar active={serverBusy} label={serverTaskLabel} />

        {error && (
          <div className="error-banner">
            <AlertTriangle size={18} />
            <span>{error}</span>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/tiff,image/bmp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleUploadFile(file);
            e.target.value = "";
          }}
        />

        {!loadedImage ? (
          <div
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleUploadFile(file);
            }}
          >
            <div className="dropzone-icon">
              <UploadCloud size={28} />
            </div>
            <h3>Upload {selectedPreset.title}</h3>
            <p>
              Drag and drop a JPEG, PNG, WebP, TIFF, or BMP image (up to 60 MB), or choose a file
              from your device.
            </p>
            <button
              type="button"
              className="btn primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <UploadCloud size={17} />
              {uploading ? "Uploading..." : "Upload Image"}
            </button>
          </div>
        ) : (
          <div className="workspace-grid">
            <div>
              <div className="panel">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 12,
                  }}
                >
                  <h3 style={{ margin: 0 }}>
                    <Crop size={17} />
                    Crop &amp; Position ({loadedImage.width} × {loadedImage.height} px)
                  </h3>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImageIcon size={15} />
                    Change Image
                  </button>
                </div>

                <div className="cropper-box">
                  <Cropper
                    image={loadedImage.previewUrl}
                    crop={cropPos}
                    zoom={zoom}
                    rotation={totalRotation}
                    aspect={aspect}
                    onCropChange={setCropPos}
                    onZoomChange={setZoom}
                    onCropComplete={onCropComplete}
                  />
                </div>

                <div className="controls-row">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setBaseRotation((r) => (r - 90 + 360) % 360)}
                  >
                    <RotateCcw size={15} /> Rotate 90° Left
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setBaseRotation((r) => (r + 90) % 360)}
                  >
                    <RotateCw size={15} /> Rotate 90° Right
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setCropPos({ x: 0, y: 0 });
                      setZoom(1);
                      setBaseRotation(0);
                      setFineTilt(0);
                      setAdjustments(defaultAdjustments());
                      setResult(null);
                    }}
                  >
                    <RefreshCw size={15} /> Reset All
                  </button>
                </div>

                <div style={{ marginTop: 14 }}>
                  <div className="slider-group">
                    <div className="slider-label">
                      <span className="slider-label-left">
                        <ZoomIn size={15} /> Zoom
                      </span>
                      <span>{zoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={4}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                    />
                  </div>

                  <div className="slider-group">
                    <div className="slider-label">
                      <span className="slider-label-left">
                        <RotateCw size={15} /> Fine Tilt Correction
                      </span>
                      <span>{fineTilt > 0 ? `+${fineTilt}°` : `${fineTilt}°`}</span>
                    </div>
                    <input
                      type="range"
                      min={-15}
                      max={15}
                      step={0.5}
                      value={fineTilt}
                      onChange={(e) => setFineTilt(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              <div className="panel">
                <h3>
                  <SlidersHorizontal size={17} /> Image Adjustments
                </h3>
                <div className="slider-group">
                  <div className="slider-label">
                    <span className="slider-label-left">
                      <Sun size={15} /> Brightness
                    </span>
                    <span>{adjustments.brightness}</span>
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={30}
                    step={1}
                    value={adjustments.brightness}
                    onChange={(e) =>
                      setAdjustments((prev) => ({
                        ...prev,
                        brightness: Number(e.target.value),
                      }))
                    }
                  />
                </div>

                <div className="slider-group">
                  <div className="slider-label">
                    <span className="slider-label-left">
                      <Contrast size={15} /> Contrast
                    </span>
                    <span>{adjustments.contrast}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    step={1}
                    value={adjustments.contrast}
                    onChange={(e) =>
                      setAdjustments((prev) => ({
                        ...prev,
                        contrast: Number(e.target.value),
                      }))
                    }
                  />
                </div>

                {selectedPreset.cleanup && (
                  <>
                    <div className="slider-group">
                      <div className="slider-label">
                        <span className="slider-label-left">
                          <Sparkles size={15} /> Background Cleanup (Neutralize Paper &amp; Shadows)
                        </span>
                        <span>{adjustments.cleanup}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={adjustments.cleanup}
                        onChange={(e) =>
                          setAdjustments((prev) => ({
                            ...prev,
                            cleanup: Number(e.target.value),
                          }))
                        }
                      />
                    </div>

                    {(selectedPreset.id === "signature" || selectedPreset.id === "declaration") && (
                      <label className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={adjustments.auto_trim}
                          onChange={(e) =>
                            setAdjustments((prev) => ({
                              ...prev,
                              auto_trim: e.target.checked,
                            }))
                          }
                        />
                        <span>
                          Trim excess blank paper margin (requires background cleanup &gt; 0%)
                        </span>
                      </label>
                    )}
                  </>
                )}
              </div>
            </div>

            <div>
              <div className="panel">
                <h3>
                  <ImageIcon size={17} /> Before / After Preview
                </h3>
                <div className="preview-compare">
                  <div className="preview-card">
                    <span>Original</span>
                    <img src={loadedImage.previewUrl} alt="Original upload" />
                  </div>
                  <div className="preview-card">
                    <span>
                      Processed ({selectedPreset.width}×{selectedPreset.height})
                    </span>
                    {afterPreviewUrl ? (
                      <img src={afterPreviewUrl} alt="Processed preview" />
                    ) : (
                      <p style={{ fontSize: "0.85rem", color: "#64748b" }}>Generating...</p>
                    )}
                  </div>
                </div>

                <div className="action-bar">
                  <button
                    type="button"
                    className="btn primary"
                    disabled={converting}
                    onClick={() => void handleConvert()}
                    style={{ flex: 1 }}
                  >
                    <FileCheck2 size={17} />
                    {converting ? "Converting..." : "Convert & Validate"}
                  </button>
                </div>
              </div>

              {result && (
                <div className="panel">
                  <h3>
                    <CheckCircle2 size={17} /> Validation Checklist — {selectedPreset.title}
                  </h3>
                  <div className="check-list">
                    {result.checks.map((check) => (
                      <div key={check.label} className="check-item">
                        <div className="check-top">
                          <span>{check.label}</span>
                          <span className={`badge ${check.status}`}>
                            <StatusIcon status={check.status} />
                            {statusLabel(check.status)}
                          </span>
                        </div>
                        <div className="check-detail">{check.detail}</div>
                        {check.hint && <div className="check-hint">{check.hint}</div>}
                      </div>
                    ))}
                  </div>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={userConfirmed}
                      onChange={(e) => setUserConfirmed(e.target.checked)}
                    />
                    <span>
                      I have inspected the before/after preview and confirmed the subject or
                      handwriting is clear and accurate.
                    </span>
                  </label>

                  <button
                    type="button"
                    className="btn primary"
                    disabled={!result.allValid || !userConfirmed}
                    onClick={() => void handleDownload()}
                    style={{ width: "100%" }}
                  >
                    <Download size={17} />
                    Save {result.outputName} ({(result.fileSizeBytes / 1024).toFixed(1)} KB)
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {footer}
    </div>
  );
}
