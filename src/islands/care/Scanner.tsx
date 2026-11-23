// "Scan their code" (MY-CARE-PLAN 6.3, T7; Doctor.dc.html:186-190; phase D, D11; DB29). Mounted
// only by the person's tap on the tab, which is the tap that starts the camera (P:839): the rear
// camera through getUserMedia, frames read on the phone and never sent. The browser's own
// BarcodeDetector where it exists, else the qr package's (qr/decode.js), loaded then. Only our
// format counts (src/lib/care/code.ts): anything else shows W53 and the camera stays on. The
// camera stops when this unmounts (the other tab, the sheet closing, a code found).
import { useEffect, useRef, useState } from 'preact/hooks';
import { scannedCode } from '../../lib/care/code.ts';

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}

export interface ScannerProps {
  /** The finder's text until the video shows (DR:187). */
  finder: string;
  /** W53 and W54 (MC8). */
  eNotCode: string;
  eCamera: string;
  /** A code of ours was read. */
  onCode: (code: string) => void;
}

/** A frame every this many milliseconds: enough to feel instant, little work on a slow phone. */
const EVERY_MS = 250;

async function detector(): Promise<Detector> {
  const native = (globalThis as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => Detector }).BarcodeDetector;
  if (native) return new native({ formats: ['qr_code'] });
  const { BarcodeDetector } = await import('qr/decode.js');
  return new BarcodeDetector({ formats: ['qr_code'] }) as unknown as Detector;
}

export function Scanner({ finder, eNotCode, eCamera, onCode }: ScannerProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [note, setNote] = useState('');
  const latest = useRef(onCode);
  latest.current = onCode;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      for (const track of stream?.getTracks() ?? []) track.stop();
    };
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped) return stop();
        const el = video.current;
        if (!el) return stop();
        el.srcObject = stream;
        await el.play();
        const reader = await detector();
        if (stopped) return;
        setLive(true);
        const look = async () => {
          if (stopped) return;
          try {
            const found = await reader.detect(el);
            const text = found[0]?.rawValue;
            if (!stopped && text !== undefined) {
              const code = scannedCode(text);
              if (code) {
                stop();
                latest.current(code);
                return;
              }
              setNote(eNotCode);
            }
          } catch {
            // A frame the decoder couldn't read: try the next one.
          }
          if (!stopped) timer = setTimeout(() => void look(), EVERY_MS);
        };
        void look();
      } catch {
        // Permission refused, no camera, or the decoder failing to load: the typed field stays.
        const gone = stopped;
        stop();
        if (!gone) setNote(eCamera);
      }
    })();
    return stop;
  }, []);

  return (
    <>
      <div class="c-finder" data-live={live ? '1' : '0'}>
        {!live && <span aria-hidden="true">{finder}</span>}
        <video ref={video} muted playsInline aria-hidden="true" />
      </div>
      <p class="c-muted c-scan-note" role="status">
        {note}
      </p>
    </>
  );
}
