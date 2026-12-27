export interface DesktopOutboxItem {
  id: string;
  createdAt: string;
  kind: 'create' | 'update' | 'batch' | 'bot' | 'conditional';
  payload: unknown;
  status: 'pending' | 'conflict';
  error?: string;
}

export interface DesktopStatus {
  online: boolean;
  pending: number;
  conflicts: number;
  deviceCode: string;
  lastSync?: string;
}

export interface CaremateDesktopBridge {
  deviceCode: () => Promise<string>;
  status: () => Promise<DesktopStatus>;
  setOnline: (online: boolean) => Promise<void>;
  getMeta: (key: string) => Promise<string | undefined>;
  setMeta: (key: string, value: string) => Promise<void>;
  upsert: (resource: unknown) => Promise<void>;
  get: (resourceType: string, id: string) => Promise<unknown | undefined>;
  list: (resourceType: string) => Promise<unknown[]>;
  enqueue: (item: DesktopOutboxItem) => Promise<void>;
  outbox: () => Promise<DesktopOutboxItem[]>;
  updateOutbox: (item: DesktopOutboxItem) => Promise<void>;
  removeOutbox: (id: string) => Promise<void>;
  mapId: (localId: string, serverType: string, serverId: string) => Promise<void>;
  mappedId: (localId: string) => Promise<{ resourceType: string; id: string } | undefined>;
}

declare global {
  interface Window {
    caremateDesktop?: CaremateDesktopBridge;
  }
}

export {};
