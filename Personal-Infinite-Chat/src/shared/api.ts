export interface PicStatus {
  ready: boolean;
  appVersion: string;
  schemaVersion: number;
}

export interface PicBridge {
  getStatus(): Promise<PicStatus>;
}
