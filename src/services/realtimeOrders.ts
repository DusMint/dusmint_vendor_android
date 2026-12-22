import { AppState, AppStateStatus } from 'react-native';
import { VendorOrderItem } from '../api-client/types';

const SUPABASE_REALTIME_URL =
  'wss://llvulxhjpyztuoorcacz.supabase.co/realtime/v1/websocket';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxsdnVseGhqcHl6dHVvb3JjYWN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNzExNjAsImV4cCI6MjA5ODY0NzE2MH0.yVEm7ra2IjJ6xZWIIQj9KBJbCdsE6KItkLOjHM64zcU';

export type VendorOrderEventType = 'new_order' | 'order_cancelled';

export interface VendorNewOrderPayload {
  orderId: string;
  orderNumber: string;
  orderCode?: string;
  partId: string;
  vendorId: string;
  vendorName?: string;
  status?: string;
  slotTime?: string;
  subtotal?: number;
  subtotalPaise?: number;
  commissionPct?: number;
  netPayoutPaise?: number;
  createdAt?: string;
  acceptDeadline?: string;
  paymentMode?: string;
  items?: VendorOrderItem[];
}

export interface VendorOrderSocketEvent {
  event: VendorOrderEventType;
  payload: VendorNewOrderPayload;
}

function safeSocketSend(socket: WebSocket | null, payload: Record<string, unknown>) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(payload));
  } catch {}
}

/**
 * Ref-counted Supabase Realtime WebSocket subscriber for `vendor:{vendorId}`.
 * Multiple mounted components (App.tsx + VendorOrdersScreen) share ONE socket per vendorId,
 * avoiding duplicate connections, duplicate vibrations, or missed reconnect syncs.
 */
interface SharedVendorHub {
  vendorId: string;
  listeners: Set<(evt: VendorOrderSocketEvent) => void>;
  reconnectListeners: Set<() => void>;
  teardown: () => void;
}

const vendorHubs = new Map<string, SharedVendorHub>();

export function subscribeVendorOrders(
  vendorId: string,
  onEvent: (evt: VendorOrderSocketEvent) => void,
  onReconnect?: () => void
): () => void {
  if (!vendorId) return () => {};

  let hub = vendorHubs.get(vendorId);
  if (!hub) {
    const listeners = new Set<(evt: VendorOrderSocketEvent) => void>();
    const reconnectListeners = new Set<() => void>();

    let ws: WebSocket | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCaller = false;
    let hasConnectedOnce = false;
    let backoffMs = 2000;
    let refCounter = 1;
    const topic = `realtime:vendor:${vendorId}`;

    const clearTimers = () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const disconnect = () => {
      clearTimers();
      const target = ws;
      ws = null;
      if (target) {
        safeSocketSend(target, { topic, event: 'phx_leave', payload: {}, ref: String(refCounter++) });
        try {
          if (target.readyState === WebSocket.OPEN || target.readyState === WebSocket.CONNECTING) {
            target.close();
          }
        } catch {}
      }
    };

    const connect = () => {
      if (closedByCaller || AppState.currentState !== 'active') return;
      disconnect();

      try {
        const socket = new WebSocket(`${SUPABASE_REALTIME_URL}?apikey=${SUPABASE_ANON_KEY}&vsn=1.0.0`);
        ws = socket;

        socket.onopen = () => {
          if (closedByCaller || ws !== socket || socket.readyState !== WebSocket.OPEN) return;
          backoffMs = 2000;

          safeSocketSend(socket, {
            topic,
            event: 'phx_join',
            payload: { config: { broadcast: { self: false } } },
            ref: String(refCounter++),
          });

          heartbeatTimer = setInterval(() => {
            if (closedByCaller || ws !== socket) return;
            safeSocketSend(socket, {
              topic: 'phoenix',
              event: 'heartbeat',
              payload: {},
              ref: String(refCounter++),
            });
          }, 25000);

          if (hasConnectedOnce) {
            reconnectListeners.forEach((cb) => {
              try { cb(); } catch {}
            });
          }
          hasConnectedOnce = true;
        };

        socket.onmessage = (msg) => {
          if (closedByCaller || ws !== socket) return;
          try {
            const parsed = JSON.parse(String(msg.data));
            if (parsed?.event === 'broadcast' && parsed?.payload?.event) {
              const innerEvent = parsed.payload.event as VendorOrderEventType;
              if (innerEvent === 'new_order' || innerEvent === 'order_cancelled') {
                const innerPayload = parsed.payload.payload as VendorNewOrderPayload;
                if (innerPayload && (!innerPayload.vendorId || innerPayload.vendorId === vendorId)) {
                  listeners.forEach((cb) => {
                    try { cb({ event: innerEvent, payload: innerPayload }); } catch {}
                  });
                }
              }
            }
          } catch {}
        };

        socket.onclose = () => {
          if (ws !== socket) return;
          clearTimers();
          if (!closedByCaller && AppState.currentState === 'active') {
            reconnectTimer = setTimeout(connect, backoffMs);
            backoffMs = Math.min(backoffMs * 2, 30000);
          }
        };

        socket.onerror = () => {
          // Handled cleanly by onclose backoff reconnect
        };
      } catch {}
    };

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (closedByCaller) return;
      if (nextState === 'active') {
        connect();
      } else {
        disconnect();
      }
    });

    connect();

    hub = {
      vendorId,
      listeners,
      reconnectListeners,
      teardown: () => {
        closedByCaller = true;
        appStateSub.remove();
        disconnect();
        vendorHubs.delete(vendorId);
      },
    };
    vendorHubs.set(vendorId, hub);
  }

  hub.listeners.add(onEvent);
  if (onReconnect) {
    hub.reconnectListeners.add(onReconnect);
  }

  return () => {
    const activeHub = vendorHubs.get(vendorId);
    if (!activeHub) return;
    activeHub.listeners.delete(onEvent);
    if (onReconnect) {
      activeHub.reconnectListeners.delete(onReconnect);
    }
    if (activeHub.listeners.size === 0) {
      activeHub.teardown();
    }
  };
}
