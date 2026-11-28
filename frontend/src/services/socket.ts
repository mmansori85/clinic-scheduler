import { io, Socket } from 'socket.io-client';

class SocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();

  connect() {
    if (this.socket) return;

    this.socket = io('/', {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.socket?.emit('subscribe:calendar');
    });

    // Route incoming events to registered listeners
    const events = [
      'calendar:updated',
      'appointment:created',
      'appointment:updated',
      'appointment:cancelled',
      'appointment:rescheduled',
      'surgery:status_updated',
      'patient:created',
      'patient:updated',
      'waiting_list:updated',
      'notification:new',
    ];

    events.forEach((event) => {
      this.socket?.on(event, (data) => {
        const callbacks = this.listeners.get(event);
        if (callbacks) {
          callbacks.forEach((cb) => cb(data));
        }
      });
    });
  }

  subscribe(event: string, callback: (data: any) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketService = new SocketService();
