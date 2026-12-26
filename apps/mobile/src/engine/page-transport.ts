import type { EngineTransport } from './uci-engine';

/** Connects UciEngine to the engine page, holding commands back until the page has loaded. */
export class PageTransport implements EngineTransport {
  private listeners = new Set<(line: string) => void>();
  private waiting: string[] = [];
  private post: ((line: string) => void) | null = null;

  send(line: string) {
    if (this.post) this.post(line);
    else this.waiting.push(line);
  }

  onLine(listener: (line: string) => void) {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  connect(post: (line: string) => void) {
    this.post = post;
    this.waiting.splice(0).forEach(post);
  }

  disconnect() {
    this.post = null;
    this.waiting = [];
  }

  receive(line: string) {
    for (const l of [...this.listeners]) l(line);
  }
}
