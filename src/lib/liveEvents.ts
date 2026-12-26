import { EventEmitter } from 'events';

export type LiveEventType =
  | 'cms_updated'
  | 'settings_updated'
  | 'protocol_updated'
  | 'media_updated'
  | 'engagement_updated'
  | 'audit_updated';

export interface LivePortalEvent {
  type: LiveEventType;
  siteId: number;
  resource?: string;
  protocolCode?: string;
  timestamp: string;
}

class LiveEventHub {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(200);
  }

  publish(event: Omit<LivePortalEvent, 'timestamp'>) {
    const payload: LivePortalEvent = {
      ...event,
      timestamp: new Date().toISOString(),
    };
    this.emitter.emit('portal_event', payload);
  }

  subscribe(listener: (event: LivePortalEvent) => void): () => void {
    this.emitter.on('portal_event', listener);
    return () => {
      this.emitter.off('portal_event', listener);
    };
  }
}

export const liveEventHub = new LiveEventHub();
