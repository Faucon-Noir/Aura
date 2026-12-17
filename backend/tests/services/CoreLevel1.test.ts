/// <reference types="jest" />

import { AuraEventType } from "aura-shared";
import type { AuraEvent, AuraProviderModule, PluginInfo, ProviderStatus } from "aura-shared";
import { EventBus } from "../../src/events/EventBus";
import { ProviderRegistry } from "../../src/core/ProviderRegistry";
import { RuntimeStateService } from "../../src/services/RuntimeStateService";

const event = (): AuraEvent => ({
  type: AuraEventType.ProviderEvent,
  payload: {},
  timestamp: new Date(),
});

function provider(id: string, initialStatus: ProviderStatus = "connected") {
  let status = initialStatus;
  const module: AuraProviderModule<{ id: string }> = {
    id,
    name: id,
    start: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
    getStatus: () => status,
    getOperations: () => ({ id }),
  };
  return { module, setStatus: (value: ProviderStatus) => { status = value; } };
}

const metadata = { type: "test", metrics: { commandCount: 2 }, details: {} };

describe("EventBus", () => {
  it("limits history, emits events and releases listeners on abort or unsubscribe", () => {
    expect(() => new EventBus(0)).toThrow(RangeError);
    const bus = new EventBus(2);
    const controller = new AbortController();
    const listener = jest.fn();
    const unsubscribe = bus.onAuraEvent(listener, controller.signal);
    const first = event();
    const second = event();
    const third = event();
    bus.emitAuraEvent(first);
    bus.emitAuraEvent(second);
    controller.abort();
    unsubscribe();
    bus.emitAuraEvent(third);
    expect(listener).toHaveBeenCalledTimes(2);
    expect(bus.getHistory()).toEqual([second, third]);
    bus.getHistory().pop();
    expect(bus.getHistory()).toHaveLength(2);
    bus.onAuraEvent(listener, controller.signal);
    bus.emitAuraEvent(event());
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("removes all registrations of a listener and their abort handlers", () => {
    const bus = new EventBus();
    const controller = new AbortController();
    const listener = jest.fn();
    const removeAbort = jest.spyOn(controller.signal, "removeEventListener");
    bus.onAuraEvent(listener, controller.signal);
    bus.onAuraEvent(listener);
    bus.offAuraEvent(listener);
    bus.emitAuraEvent(event());
    expect(listener).not.toHaveBeenCalled();
    expect(removeAbort).toHaveBeenCalledWith("abort", expect.any(Function));
  });
});

describe("ProviderRegistry", () => {
  it("uses the configured default and handles an empty configuration", async () => {
    const previous = process.env.ENABLED_PROVIDERS;
    try {
      delete process.env.ENABLED_PROVIDERS;
      const registry = new ProviderRegistry();
      const discord = provider("discord");
      registry.registerProvider(discord.module, metadata);
      expect(registry.hasActiveProvider("discord")).toBe(false);
      await registry.startAllProviders({});
      expect(registry.hasActiveProvider("discord")).toBe(true);
      await registry.stopAllProviders();
      process.env.ENABLED_PROVIDERS = "";
      const empty = new ProviderRegistry();
      empty.registerProvider(discord.module, metadata);
      await empty.startAllProviders({});
      expect(empty.hasActiveProvider("discord")).toBe(false);
    } finally {
      if (previous === undefined) delete process.env.ENABLED_PROVIDERS;
      else process.env.ENABLED_PROVIDERS = previous;
    }
  });

  it("supports zero, one and several independent configured providers", async () => {
    const registry = new ProviderRegistry("discord, twitch, teamspeak");
    const context = { core: true };
    await registry.startAllProviders(context);
    expect(registry.getProviderInfoList()).toEqual([]);
    const discord = provider("discord");
    const twitch = provider("twitch", "connecting");
    const teamspeak = provider("teamspeak");
    const other = provider("other");
    for (const item of [discord, twitch, teamspeak, other]) {
      registry.registerProvider(item.module, metadata);
    }
    expect(() => registry.registerProvider(discord.module, metadata)).toThrow("already registered");
    await registry.startAllProviders(context);
    await registry.startAllProviders(context);
    expect(discord.module.start).toHaveBeenCalledTimes(1);
    expect(discord.module.start).toHaveBeenCalledWith(context);
    expect(other.module.start).not.toHaveBeenCalled();
    expect(registry.getProviderOperations<{ id: string }>("discord")).toEqual({ id: "discord" });
    expect(registry.getProviderOperations("missing")).toBeUndefined();
    expect(registry.hasActiveProvider("twitch")).toBe(false);
    twitch.setStatus("connected");
    expect(registry.hasActiveProvider("twitch")).toBe(true);
    expect(registry.getProviderInfoList().map((p) => p.status)).toEqual([
      "connected", "connected", "connected", "disabled",
    ]);
    await registry.stopAllProviders();
    expect(discord.module.stop).toHaveBeenCalledTimes(1);
    expect(registry.hasActiveProvider("discord")).toBe(false);
  });

  it("reports startup and shutdown failures without preventing other providers", async () => {
    const registry = new ProviderRegistry("a,b");
    const a = provider("a");
    const b = provider("b");
    jest.mocked(a.module.start).mockRejectedValueOnce(new Error("start failure"));
    registry.registerProvider(a.module, metadata);
    registry.registerProvider(b.module, metadata);
    await expect(registry.startAllProviders({})).rejects.toThrow("a: start failure");
    expect(registry.hasActiveProvider("b")).toBe(true);
    await registry.startAllProviders({});
    jest.mocked(a.module.stop).mockRejectedValueOnce("stop failure");
    await expect(registry.stopAllProviders()).rejects.toThrow("a: stop failure");
    expect(b.module.stop).toHaveBeenCalledTimes(1);
    await registry.stopAllProviders();
    expect(a.module.stop).toHaveBeenCalledTimes(2);
  });
});

describe("RuntimeStateService", () => {
  afterEach(() => jest.useRealTimers());

  it("aggregates current provider and plugin states and expires event counts", async () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const bus = new EventBus();
    const registry = new ProviderRegistry("discord,no-commands");
    const discord = provider("discord");
    registry.registerProvider(discord.module, metadata);
    const disabled = provider("disabled");
    registry.registerProvider(disabled.module, metadata);
    const noCommands = provider("no-commands", "disconnected");
    registry.registerProvider(noCommands.module, { type: "test", metrics: {}, details: {} });
    await registry.startAllProviders({});
    const state = new RuntimeStateService(registry, bus);
    const plugin: PluginInfo = {
      id: "ping", name: "Ping", version: "1", description: "",
      status: "active", requiredProviders: ["discord"], permissions: [],
    };
    state.setPluginInfo(plugin);
    bus.emitAuraEvent(event());
    jest.advanceTimersByTime(30_000);
    bus.emitAuraEvent(event());
    expect(state.getMetrics()).toEqual({
      activeProviders: 1, connectedProviders: 1, activePlugins: 1,
      commandCount: 2, eventsPerMinute: 2,
    });
    discord.setStatus("connecting");
    expect(state.getMetrics().connectedProviders).toBe(0);
    jest.advanceTimersByTime(30_000);
    expect(state.getMetrics().eventsPerMinute).toBe(1);
    state.removePlugin("ping");
    expect(state.getPluginInfoList()).toEqual([]);
    state.setPluginInfo(plugin);
    state.resetState();
    expect(state.getMetrics().eventsPerMinute).toBe(0);
    expect(state.getMetrics().activePlugins).toBe(0);
    state.dispose();
    bus.emitAuraEvent(event());
    expect(state.getMetrics().eventsPerMinute).toBe(0);
    await registry.stopAllProviders();
  });
});
