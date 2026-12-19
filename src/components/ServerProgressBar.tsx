import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

interface ServerProgressBarProps {
  active: boolean;
  label: string;
}

/**
 * Displays a smooth animated percentage progress bar ONLY when a server
 * operation takes longer than ~320ms, avoiding flicker on fast responses.
 */
export function ServerProgressBar({ active, label }: ServerProgressBarProps) {
  const [visible, setVisible] = useState(false);
  const [percent, setPercent] = useState(0);
  const [slowServer, setSlowServer] = useState(false);

  useEffect(() => {
    if (!active) {
      if (visible) {
        setPercent(100);
        const hideTimer = window.setTimeout(() => {
          setVisible(false);
          setPercent(0);
          setSlowServer(false);
        }, 280);
        return () => window.clearTimeout(hideTimer);
      }
      return;
    }

    const showTimer = window.setTimeout(() => {
      setVisible(true);
      setPercent(12);
    }, 320);

    const slowTimer = window.setTimeout(() => {
      setSlowServer(true);
    }, 4000);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(slowTimer);
    };
  }, [active, visible]);

  useEffect(() => {
    if (!visible || !active) return;

    const interval = window.setInterval(() => {
      setPercent((prev) => {
        if (prev >= 92) return prev;
        const step = Math.max(0.6, (92 - prev) * 0.085);
        return Math.min(92, Number((prev + step).toFixed(1)));
      });
    }, 120);

    return () => window.clearInterval(interval);
  }, [visible, active]);

  if (!visible) return null;

  return (
    <div className="progress-card" role="status" aria-live="polite">
      <div className="progress-header">
        <div className="progress-label">
          <Loader2 size={17} style={{ animation: "spin 1s linear infinite" }} />
          <span>{label}</span>
        </div>
        <span className="progress-percent">{Math.round(percent)}%</span>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
      {slowServer && (
        <p className="progress-sub">
          The backend is taking a moment (it may be waking from sleep or processing a high-resolution image).
        </p>
      )}
    </div>
  );
}
