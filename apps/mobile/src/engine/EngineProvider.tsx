import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { EngineView } from './EngineView';
import { PageTransport } from './page-transport';
import { UciEngine } from './uci-engine';

const EngineContext = createContext<UciEngine | null>(null);

/** Keeps one Stockfish alive for the screens inside it, and replaces it if it crashes. */
export function EngineProvider({ children }: { children: ReactNode }) {
  const [instance, setInstance] = useState(() => create(0));

  const onCrash = useCallback((message: string) => {
    console.warn('Chess engine crashed:', message);
    setInstance((old) => {
      old.transport.disconnect();
      return create(old.id + 1);
    });
  }, []);

  return (
    <EngineContext.Provider value={instance.engine}>
      {children}
      {/* After three crashes it clearly can't run here, so stop retrying and let the game say so. */}
      {instance.id < 3 && (
        <EngineView
          key={instance.id}
          onLoaded={(send) => instance.transport.connect(send)}
          onLine={(line) => instance.transport.receive(line)}
          onCrash={onCrash}
        />
      )}
    </EngineContext.Provider>
  );
}

function create(id: number) {
  const transport = new PageTransport();
  return { id, transport, engine: new UciEngine(transport) };
}

export function useEngine(): UciEngine {
  const engine = useContext(EngineContext);
  if (!engine) throw new Error('useEngine must be used inside EngineProvider');
  return engine;
}
