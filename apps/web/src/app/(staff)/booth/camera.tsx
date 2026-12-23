"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import QrScanner from "qr-scanner";
import { Button } from "@/components/ui";

/** Reads a passenger's QR code with the phone (or laptop) camera, for booths without a USB scanner. */
export function CameraScan({ onScan, disabled }: { onScan: (value: string) => void; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const report = useRef(onScan);
  useEffect(() => {
    report.current = onScan;
  });

  useEffect(() => {
    if (!open || !video.current) return;
    let done = false;
    const scanner = new QrScanner(
      video.current,
      (result) => {
        if (done) return;
        done = true;
        navigator.vibrate?.(80);
        setOpen(false);
        report.current(result.data.trim());
      },
      {
        preferredCamera: "environment",
        returnDetailedScanResult: true,
        maxScansPerSecond: 15,
        // A reservation code is dense: read the middle square at high resolution (the default is 400px).
        calculateScanRegion: (v) => {
          const size = Math.min(v.videoWidth, v.videoHeight);
          const scaled = Math.min(size, 1000);
          return { x: (v.videoWidth - size) / 2, y: (v.videoHeight - size) / 2, width: size, height: size, downScaledWidth: scaled, downScaledHeight: scaled };
        },
        highlightScanRegion: true,
      },
    );
    scanner.start().catch(() => {
      setError("Couldn't open the camera. Allow camera access for this site in the browser, then try again.");
      setOpen(false);
    });
    return () => {
      done = true;
      scanner.destroy();
    };
  }, [open]);

  return (
    <div className={open ? "flex w-full flex-col gap-2" : "flex flex-col gap-2 pointer-coarse:w-full"}>
      <Button
        variant={open ? "secondary" : "primary"}
        className="self-start pointer-coarse:w-full pointer-coarse:justify-center pointer-coarse:py-3"
        disabled={disabled && !open}
        onClick={() => {
          setError(null);
          setOpen(!open);
        }}
      >
        {open ? <X aria-hidden="true" className="size-4" /> : <Camera aria-hidden="true" className="size-4" />}
        {open ? "Stop camera" : "Scan with camera"}
      </Button>
      {open && (
        <div className="relative overflow-hidden rounded-md border border-line">
          <video ref={video} muted playsInline aria-label="Camera preview: point it at the passenger's QR code" className="aspect-square w-full max-w-md object-cover" />
        </div>
      )}
      {error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
    </div>
  );
}
