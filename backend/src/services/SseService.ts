import { PassThrough } from "stream";
import { AuraEventType, getErrorMessage } from "aura-shared";
import type { AuraEvent, AuraSseEvent } from "aura-shared";
import { EventBus } from "../events/EventBus";
import { coreEvents } from "../events/coreEvents";

export class SseService {
  private readonly clients = new Map<PassThrough, NodeJS.Timeout>();
  private readonly unsubscribe: () => void;
  private nextId = 0;
  private closed = false;

  constructor(private readonly events: EventBus) {
    this.unsubscribe = events.onAuraEvent((event) => this.broadcast(event));
  }

  subscribe(): PassThrough {
    if (this.closed) throw new Error("SSE service is closed");
    const stream = new PassThrough();
    const heartbeat = setInterval(() => {
      if (!stream.write(": heartbeat\n\n")) this.drop(stream);
    }, 30_000);
    this.clients.set(stream, heartbeat);
    stream.once("close", () => {
      clearInterval(heartbeat);
      this.clients.delete(stream);
    });
    stream.write("retry: 5000\n\n");
    return stream;
  }

  getHistory(): AuraEvent[] {
    return this.events.getHistory().filter((event) => this.isValid(event));
  }

  closeAll(): void {
    this.closed = true;
    this.unsubscribe();
    for (const client of this.clients.keys()) this.drop(client);
  }

  private isValid(event: AuraEvent): boolean {
    return Object.values(AuraEventType).includes(event.type);
  }

  private broadcast(event: AuraEvent): void {
    if (!this.isValid(event)) return;
    const message: AuraSseEvent = { ...event, id: String(++this.nextId) };
    let data: string;
    try {
      data = JSON.stringify(message);
    } catch (error: unknown) {
      console.error("Failed to serialize SSE event:", getErrorMessage(error));
      return;
    }
    const frame = `id: ${message.id}\nevent: aura-event\ndata: ${data}\n\n`;
    for (const client of this.clients.keys()) {
      if (client.destroyed || !client.write(frame)) this.drop(client);
    }
  }

  private drop(client: PassThrough): void {
    clearInterval(this.clients.get(client));
    this.clients.delete(client);
    client.destroy();
  }
}

export const sseService = new SseService(coreEvents);
