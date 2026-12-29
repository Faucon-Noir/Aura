/// <reference types="jest" />

import { AuraEventType } from "aura-shared";
import type { AuraEvent } from "aura-shared";
import { EventBus } from "../../src/events/EventBus";
import { SseService } from "../../src/services/SseService";

const event = (type = AuraEventType.ProviderStatus): AuraEvent => ({
  type, payload: { providerId: "discord" }, timestamp: new Date("2026-01-01T00:00:00Z"),
});

describe("SseService", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("broadcasts valid events to multiple clients with IDs, retry and heartbeats", () => {
    jest.useFakeTimers();
    const bus = new EventBus();
    const service = new SseService(bus);
    const one = service.subscribe();
    const two = service.subscribe();
    const firstWrite = jest.spyOn(one, "write");
    const secondWrite = jest.spyOn(two, "write");
    bus.emitAuraEvent(event());
    bus.emitAuraEvent(event(AuraEventType.PluginUpdated));
    jest.advanceTimersByTime(30_000);
    expect(one.read().toString()).toContain("retry: 5000\n\n");
    expect(firstWrite).toHaveBeenNthCalledWith(1, expect.stringContaining('id: 1\nevent: aura-event\ndata: {"type":"provider.status"'));
    expect(firstWrite).toHaveBeenNthCalledWith(2, expect.stringContaining('"id":"2"'));
    expect(firstWrite).toHaveBeenNthCalledWith(3, ": heartbeat\n\n");
    expect(secondWrite.mock.calls).toEqual(firstWrite.mock.calls);
    one.destroy();
    two.destroy();
    service.closeAll();
    jest.runAllTicks();
    expect(jest.getTimerCount()).toBe(0);
    expect(() => service.subscribe()).toThrow("closed");
  });

  it("filters invalid events, exposes history and reports serialization errors", () => {
    const bus = new EventBus();
    const service = new SseService(bus);
    const stream = service.subscribe();
    const listener = jest.fn();
    stream.on("data", listener);
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    bus.emitAuraEvent(event("invalid" as AuraEventType));
    const circular: { self?: unknown } = {};
    circular.self = circular;
    bus.emitAuraEvent({ ...event(), payload: circular });
    expect(error).toHaveBeenCalledWith("Failed to serialize SSE event:", expect.any(String));
    expect(service.getHistory()).toHaveLength(1);
    expect(listener).not.toHaveBeenCalledWith(expect.stringContaining("event: aura-event"));
    service.closeAll();
  });

  it("disconnects a slow client and cleans up its heartbeat", () => {
    jest.useFakeTimers();
    const bus = new EventBus();
    const service = new SseService(bus);
    const stream = service.subscribe();
    const write = jest.spyOn(stream, "write").mockReturnValue(false);
    bus.emitAuraEvent(event());
    expect(stream.destroyed).toBe(true);
    write.mockRestore();
    service.closeAll();
    jest.runAllTicks();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("disconnects a client that cannot receive a heartbeat", () => {
    jest.useFakeTimers();
    const service = new SseService(new EventBus());
    const stream = service.subscribe();
    jest.spyOn(stream, "write").mockReturnValue(false);
    jest.advanceTimersByTime(30_000);
    expect(stream.destroyed).toBe(true);
    service.closeAll();
    jest.runAllTicks();
    expect(jest.getTimerCount()).toBe(0);
  });
});
