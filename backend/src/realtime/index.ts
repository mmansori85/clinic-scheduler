import { Server as SocketIOServer } from 'socket.io';
import type { Server as HttpServer } from 'http';

let io: SocketIOServer | null = null;

export function initRealtime(server: HttpServer): SocketIOServer {
  io = new SocketIOServer(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  io.on('connection', (socket) => {
    socket.on('subscribe:calendar', () => {
      socket.join('calendar-room');
    });

    socket.on('disconnect', () => {
      // client disconnected
    });
  });

  return io;
}

export function broadcast(event: string, data: any) {
  if (io) {
    io.emit(event, {
      event,
      data,
      timestamp: new Date().toISOString(),
    });
  }
}
