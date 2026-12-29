import { EventEmitter } from "events";
import type { AuraEvent } from "aura-shared";

type EventListener = (event: AuraEvent) => void;

export class EventBus {
  private readonly emitter = new EventEmitter();
  private readonly history: AuraEvent[] = [];
  private readonly subscriptions = new Map<EventListener, Set<() => void>>();

  constructor(private readonly historyLimit = 100) {
    if (!Number.isInteger(historyLimit) || historyLimit < 1) {
      throw new RangeError("Event history limit must be a positive integer");
    }
  }

  emitAuraEvent(event: AuraEvent): void {
    this.history.push(event);
    if (this.history.length > this.historyLimit) this.history.shift();
    this.emitter.emit("aura-event", event);
  }

  onAuraEvent(listener: EventListener, signal?: AbortSignal): () => void {
    if (signal?.aborted) return () => { };
    const handler = (event: AuraEvent) => listener(event);
    const subscriptions = this.subscriptions.get(listener) ?? new Set<() => void>();
    const unsubscribe = () => {
      if (!subscriptions.has(unsubscribe)) return;
      this.emitter.off("aura-event", handler);
      signal?.removeEventListener("abort", unsubscribe);
      subscriptions.delete(unsubscribe);
      if (!subscriptions.size) this.subscriptions.delete(listener);
    };
    subscriptions.add(unsubscribe);
    this.subscriptions.set(listener, subscriptions);
    this.emitter.on("aura-event", handler);
    signal?.addEventListener("abort", unsubscribe, { once: true });
    return unsubscribe;
  }

  offAuraEvent(listener: EventListener): void {
    this.subscriptions.get(listener)?.forEach((unsubscribe) => unsubscribe());
  }

  getHistory(): AuraEvent[] {
    return this.history.slice();
  }
}
