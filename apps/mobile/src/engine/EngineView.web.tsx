import { Asset } from 'expo-asset';
import { useEffect, useRef } from 'react';
import type { EngineViewProps } from './EngineViewProps';

const page = Asset.fromModule(require('../../assets/engine/engine.html')).uri;

/** Browser version, used for development: the same engine page in a hidden iframe. */
export function EngineView({ onLoaded, onLine, onCrash }: EngineViewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handlers = useRef({ onLoaded, onLine, onCrash });
  handlers.current = { onLoaded, onLine, onCrash };

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      const line = e.data?.chessEngine;
      if (e.source !== frame.current?.contentWindow || typeof line !== 'string') return;
      if (line === 'loaded') {
        handlers.current.onLoaded((command) =>
          frame.current?.contentWindow?.postMessage({ chessCommand: command }, '*'),
        );
      } else if (line.startsWith('error ')) handlers.current.onCrash(line.slice(6));
      else handlers.current.onLine(line);
    };
    window.addEventListener('message', listen);
    // Set the address only once we are listening, so the "loaded" message can't be missed.
    if (frame.current) frame.current.src = page;
    return () => window.removeEventListener('message', listen);
  }, []);

  return <iframe ref={frame} title="Chess engine" aria-hidden style={{ display: 'none' }} />;
}
