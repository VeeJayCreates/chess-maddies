export interface EngineViewProps {
  onLoaded(send: (command: string) => void): void;
  onLine(line: string): void;
  onCrash(message: string): void;
}
