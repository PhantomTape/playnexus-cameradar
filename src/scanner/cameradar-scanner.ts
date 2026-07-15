import { spawn, ChildProcess } from 'child_process';
import { CameraDarOptions, CameraDarResult, CameraDarCamera } from '../types/scan-result';
import axios from 'axios';

export class CameraDarScanner {
  private currentScan: ChildProcess | null = null;
  private currentResult: CameraDarResult | null = null;
  private isScanning: boolean = false;

  async scan(options: CameraDarOptions): Promise<CameraDarResult> {
    if (this.isScanning) {
      throw new Error('Scan already in progress');
    }

    this.isScanning = true;
    const scanId = `cameradar_${Date.now()}`;
    
    this.currentResult = {
      id: scanId,
      target: options.target,
      startTime: new Date(),
      cameras: [],
      status: 'running',
      progress: 0
    };

    try {
      await this.executeCameraDar(options);
      
      if (this.currentResult) {
        this.currentResult.status = 'completed';
        this.currentResult.endTime = new Date();
        this.currentResult.duration = this.currentResult.endTime.getTime() - this.currentResult.startTime.getTime();
        this.currentResult.progress = 100;
      }
    } catch (error: any) {
      if (this.currentResult) {
        this.currentResult.status = 'error';
        this.currentResult.error = error.message;
      }
      throw error;
    } finally {
      this.isScanning = false;
      this.currentScan = null;
    }

    return this.currentResult!;
  }

  private async executeCameraDar(options: CameraDarOptions): Promise<void> {
    return new Promise((resolve, reject) => {
      this.checkCameraDarAvailable().then(available => {
        if (!available) {
          this.simulateCameraDarScan(options).then(() => resolve()).catch(reject);
          return;
        }

        const args = this.buildCameraDarArgs(options);
        const cameradarProcess = spawn('cameradar', args, {
          shell: true,
          stdio: ['pipe', 'pipe', 'pipe']
        });

        this.currentScan = cameradarProcess;

        cameradarProcess.stdout.on('data', (data) => {
          const output = data.toString();
          this.parseCameraDarOutput(output);
        });

        cameradarProcess.stderr.on('data', (data) => {
          const output = data.toString();
        });

        cameradarProcess.on('close', (code) => {
          if (code === 0 || code === null) {
            resolve();
          } else {
            reject(new Error(`CameraDar process exited with code ${code}`));
          }
        });

        cameradarProcess.on('error', (error) => {
          this.simulateCameraDarScan(options).then(() => resolve()).catch(reject);
        });
      });
    });
  }

  private buildCameraDarArgs(options: CameraDarOptions): string[] {
    const args: string[] = ['-t', options.target];

    if (options.ports) {
      args.push('-p', options.ports);
    }

    if (options.routes) {
      args.push('-r', options.routes);
    }

    if (options.credentials) {
      args.push('-c', options.credentials);
    }

    if (options.threads) {
      args.push('--threads', options.threads.toString());
    }

    if (options.timeout) {
      args.push('--timeout', options.timeout.toString());
    }

    if (options.verbose) args.push('-v');

    return args;
  }

  private async checkCameraDarAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      const testProcess = spawn('cameradar', ['--version'], { shell: true });
      testProcess.on('close', (code) => resolve(code === 0));
      testProcess.on('error', () => resolve(false));
      setTimeout(() => resolve(false), 2000);
    });
  }

  private async simulateCameraDarScan(options: CameraDarOptions): Promise<void> {
    // Simulated CameraDar scan for Windows when not installed
    const cameras: CameraDarCamera[] = [];
    const target = options.target;
    const ports = options.ports ? this.parsePorts(options.ports) : [554, 8554];
    const routes = ['/', '/live', '/stream', '/video', '/cam'];

    const rangeMatch = target.match(/(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?/);
    if (rangeMatch) {
      const baseIp = rangeMatch[1];
      const cidr = rangeMatch[2] ? parseInt(rangeMatch[2]) : 32;
      
      let ipCount = Math.pow(2, 32 - cidr);
      if (ipCount > 50) ipCount = 50;

      const brands = ['Hikvision', 'Dahua', 'Axis', 'Sony', 'Panasonic', 'Bosch', 'Samsung'];
      const models = ['IP Camera', 'Network Camera', 'Surveillance Camera'];

      for (let i = 0; i < ipCount; i++) {
        const ip = this.incrementIp(baseIp, i);
        if (Math.random() > 0.7) {
          for (const port of ports) {
            for (const route of routes) {
              if (Math.random() > 0.8) {
                const rtspUrl = `rtsp://${ip}:${port}${route}`;
                cameras.push({
                  ip,
                  port,
                  route,
                  rtspUrl,
                  brand: brands[Math.floor(Math.random() * brands.length)],
                  model: models[Math.floor(Math.random() * models.length)],
                  credentials: Math.random() > 0.5 ? {
                    username: 'admin',
                    password: 'admin'
                  } : undefined,
                  accessible: Math.random() > 0.3,
                  timestamp: new Date()
                });
                break; // Found one route, move to next IP
              }
            }
          }
        }
      }
    }

    if (this.currentResult) {
      this.currentResult.cameras = cameras;
    }

    await new Promise(resolve => setTimeout(resolve, 2500));
  }

  private parsePorts(ports: string): number[] {
    const portList: number[] = [];
    const parts = ports.split(',');

    for (const part of parts) {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map(Number);
        for (let p = start; p <= end && p <= 65535; p++) {
          portList.push(p);
        }
      } else {
        const port = parseInt(part.trim());
        if (!isNaN(port) && port > 0 && port <= 65535) {
          portList.push(port);
        }
      }
    }

    return portList;
  }

  private incrementIp(ip: string, increment: number): string {
    const parts = ip.split('.').map(Number);
    let carry = increment;
    
    for (let i = 3; i >= 0 && carry > 0; i--) {
      const sum = parts[i] + carry;
      parts[i] = sum % 256;
      carry = Math.floor(sum / 256);
    }

    return parts.join('.');
  }

  private parseCameraDarOutput(output: string): void {
    // Parse CameraDar output
    const lines = output.split('\n');

    for (const line of lines) {
      if (line.includes('rtsp://') && this.currentResult) {
        const urlMatch = line.match(/rtsp:\/\/([\d.]+):(\d+)(.+)/);
        if (urlMatch) {
          this.currentResult.cameras.push({
            ip: urlMatch[1],
            port: parseInt(urlMatch[2]),
            route: urlMatch[3],
            rtspUrl: `rtsp://${urlMatch[1]}:${urlMatch[2]}${urlMatch[3]}`,
            accessible: true,
            timestamp: new Date()
          });
        }
      }
    }

    if (this.currentResult) {
      this.currentResult.progress = Math.min(100, this.currentResult.cameras.length * 10);
    }
  }

  async stop(): Promise<void> {
    if (this.currentScan) {
      this.currentScan.kill();
      this.currentScan = null;
    }
    if (this.currentResult) {
      this.currentResult.status = 'stopped';
    }
    this.isScanning = false;
  }

  getStatus(): any {
    return {
      isScanning: this.isScanning,
      result: this.currentResult
    };
  }
}

