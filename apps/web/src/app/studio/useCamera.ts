import { useEffect, useRef, useState } from "react";

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorClass = new (options: { formats: string[] }) => Detector;

export type CameraState = "off" | "starting" | "on" | "blocked" | "missing";

/** Looks for QR codes through the camera. Uses the browser's own reader, or a small one of ours. */
export function useCamera(active: boolean, onCode: (text: string) => void) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>("off");
  const found = useRef(onCode);
  found.current = onCode;

  useEffect(() => {
    if (!active) return setState("off");
    let live = true;
    let stream: MediaStream | null = null;
    let timer = 0;
    setState("starting");

    const run = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("missing");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
      } catch (error) {
        if (live) setState((error as Error).name === "NotAllowedError" ? "blocked" : "missing");
        return;
      }
      const screen = video.current;
      if (!live || !screen) return stream.getTracks().forEach((t) => t.stop());
      screen.srcObject = stream;
      await screen.play().catch(() => {});
      if (!live) return;
      setState("on");

      const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
      let read: () => Promise<string | null>;
      try {
        if (!Native) throw new Error("No reader in this browser");
        const detector = new Native({ formats: ["qr_code"] });
        read = async () => (await detector.detect(screen))[0]?.rawValue ?? null;
        await read();
      } catch {
        const { default: jsQR } = await import("jsqr");
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        read = async () => {
          if (!context || !screen.videoWidth) return null;
          const scale = Math.min(1, 720 / screen.videoWidth);
          canvas.width = Math.round(screen.videoWidth * scale);
          canvas.height = Math.round(screen.videoHeight * scale);
          context.drawImage(screen, 0, 0, canvas.width, canvas.height);
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
          return jsQR(data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })?.data ?? null;
        };
      }
      const look = async () => {
        if (!live) return;
        const text = await read().catch(() => null);
        if (live && text) found.current(text);
        if (live) timer = window.setTimeout(look, 160);
      };
      void look();
    };
    void run();
    return () => {
      live = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  return { video, state };
}
