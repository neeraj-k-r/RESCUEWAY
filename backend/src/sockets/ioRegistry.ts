import type { Server } from 'socket.io';

let ioInstance: Server | null = null;

export function setIoInstance(io: Server): void {
  ioInstance = io;
}

export function getIoInstance(): Server | null {
  return ioInstance;
}
