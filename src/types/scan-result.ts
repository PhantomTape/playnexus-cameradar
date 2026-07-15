export interface CameraDarResult {
  id: string;
  target: string;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  cameras: CameraDarCamera[];
  status: 'running' | 'completed' | 'stopped' | 'error';
  progress: number;
  error?: string;
}

export interface CameraDarCamera {
  ip: string;
  port: number;
  route: string;
  rtspUrl: string;
  brand?: string;
  model?: string;
  credentials?: CameraDarCredentials;
  accessible: boolean;
  timestamp: Date;
}

export interface CameraDarCredentials {
  username: string;
  password: string;
}

export interface CameraDarOptions {
  target: string;
  ports?: string;
  routes?: string;
  credentials?: string;
  threads?: number;
  timeout?: number;
  verbose?: boolean;
}

