export interface LocalDb {
  url: string;
  query(sql: string): Promise<{ rows: Record<string, unknown>[] }[]>;
  stop(): Promise<void>;
}
export function startLocalDb(options: { port: number; folder?: string }): Promise<LocalDb>;
