/// <reference types="jest" />

import { Client, Events, GatewayIntentBits } from "discord.js";
import type { ChatInputCommandInteraction, Interaction } from "discord.js";
import { AuraEventType } from "aura-shared";
import type { DiscordCommand } from "aura-shared";
import { EventBus } from "../../src/events/EventBus";
import { ProviderRegistry } from "../../src/core/ProviderRegistry";
import { DiscordProviderModule } from "../../src/providers/discord/DiscordProviderModule";
import { DiscordCommandManager } from "../../src/providers/discord/DiscordCommandManager";

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

function setupClient() {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  const setGlobal = jest.fn().mockResolvedValue(undefined);
  const setGuild = jest.fn().mockResolvedValue(undefined);
  jest.spyOn(client, "login").mockResolvedValue("ok");
  jest.spyOn(client, "destroy").mockResolvedValue(undefined);
  jest.spyOn(client, "isReady").mockReturnValue(true);
  Object.defineProperty(client, "application", { value: { commands: { set: setGlobal } }, configurable: true });
  jest.spyOn(client.guilds, "fetch").mockResolvedValue({ commands: { set: setGuild } } as never);
  return { client, setGlobal, setGuild };
}

function command(name = "ping", pluginId = "plugin"): DiscordCommand {
  return { name, description: "Ping", pluginId, execute: jest.fn().mockResolvedValue(undefined) };
}

describe("Discord provider", () => {
  const savedToken = process.env.DISCORD_TOKEN;
  let log: jest.SpyInstance;
  let warn: jest.SpyInstance;
  beforeEach(() => {
    log = jest.spyOn(console, "error").mockImplementation(() => {});
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    if (savedToken === undefined) delete process.env.DISCORD_TOKEN;
    else process.env.DISCORD_TOKEN = savedToken;
    log.mockRestore();
    warn.mockRestore();
    jest.restoreAllMocks();
  });

  it("remains disconnected without a token and accepts registration through the registry", async () => {
    delete process.env.DISCORD_TOKEN;
    const { client } = setupClient();
    const provider = new DiscordProviderModule(client);
    const registry = new ProviderRegistry("discord");
    const events = new EventBus();
    registry.registerProvider(provider, provider.metadata);
    await expect(provider.start({})).rejects.toThrow("EventBus");
    await registry.startAllProviders(events);
    expect(provider.getStatus()).toBe("disconnected");
    expect(client.login).not.toHaveBeenCalled();
    expect(registry.getProviderOperations("discord")).toBeUndefined();
    expect(events.getHistory()[0].payload.status).toBe("disconnected");
    await expect(provider.start(events)).rejects.toThrow("already started");
    await registry.stopAllProviders();
  });

  it("can be constructed and stopped without starting", async () => {
    const provider = new DiscordProviderModule();
    await provider.stop();
    expect(provider.getStatus()).toBe("disconnected");
  });

  it("starts, exposes operations, forwards events and disposes listeners", async () => {
    process.env.DISCORD_TOKEN = "test-token";
    const { client, setGlobal } = setupClient();
    const provider = new DiscordProviderModule(client);
    const registry = new ProviderRegistry("discord");
    const bus = new EventBus();
    registry.registerProvider(provider, provider.metadata);
    await registry.startAllProviders(bus);
    expect(client.login).toHaveBeenCalledWith("test-token");
    expect(provider.getStatus()).toBe("connecting");
    if (!client.isReady()) throw new Error("Client should be ready");
    client.emit(Events.ClientReady, client);
    await flush();
    expect(provider.getStatus()).toBe("connected");
    expect(setGlobal).toHaveBeenCalledWith([]);
    const operations = provider.getOperations();
    const controller = new AbortController();
    const ping = command();
    await operations.registerCommand(ping, controller.signal);
    expect(registry.getProviderOperations("discord")).toBeDefined();
    expect(registry.getProviderInfoList()[0].metrics.commandCount).toBe(1);
    expect(await operations.listCommands()).toEqual([{ name: "ping", description: "Ping", pluginId: "plugin" }]);
    const reply = jest.fn().mockResolvedValue(undefined);
    client.emit(Events.InteractionCreate, {
      isChatInputCommand: () => true, commandName: "ping", user: { id: "user" }, guildId: null, reply,
    } as unknown as Interaction);
    client.emit(Events.InteractionCreate, { isChatInputCommand: () => false } as unknown as Interaction);
    await flush();
    expect(ping.execute).toHaveBeenCalledWith(expect.objectContaining({ userId: "user", guildId: null }));
    const call = jest.mocked(ping.execute).mock.calls[0][0];
    await call.reply("pong");
    expect(reply).toHaveBeenCalledWith("pong");
    client.emit(Events.GuildCreate, { id: "guild" } as never);
    client.emit(Events.GuildDelete, { id: "guild" } as never);
    expect(bus.getHistory().filter((item) => item.type === AuraEventType.ProviderEvent)).toHaveLength(2);
    expect(await operations.listGuilds()).toEqual([]);
    expect((await operations.getBotStatus()).status).toBe("connected");
    Object.defineProperty(client, "user", { value: { id: "bot", username: "Aura" }, configurable: true });
    expect((await operations.getBotStatus()).bot).toEqual({ id: "bot", username: "Aura" });
    jest.mocked(client.isReady).mockReturnValueOnce(false);
    expect((await operations.getBotStatus()).ping).toBeNull();
    client.emit(Events.ShardDisconnect, {} as never, 0);
    expect(provider.getStatus()).toBe("disconnected");
    client.emit(Events.ShardResume, 0, 0);
    await flush();
    expect(provider.getStatus()).toBe("connected");
    controller.abort();
    await flush();
    expect(await operations.listCommands()).toEqual([]);
    expect(setGlobal).toHaveBeenLastCalledWith([]);
    await registry.stopAllProviders();
    expect(client.listenerCount(Events.InteractionCreate)).toBe(0);
    expect(provider.getStatus()).toBe("disconnected");
  });

  it("reports failed login and gateway errors without leaking credentials", async () => {
    process.env.DISCORD_TOKEN = "secret";
    const { client } = setupClient();
    jest.mocked(client.login).mockRejectedValueOnce(new Error("secret"));
    const provider = new DiscordProviderModule(client);
    const bus = new EventBus();
    await expect(provider.start(bus)).rejects.toThrow("Discord connection failed");
    expect(provider.getStatus()).toBe("error");
    expect(client.listenerCount(Events.Error)).toBe(0);
    await provider.start(bus);
    client.emit(Events.Error, new Error("secret"));
    expect(provider.getStatus()).toBe("error");
    expect(log).toHaveBeenCalledWith("Discord client error");
    await provider.stop();
  });
});

describe("DiscordCommandManager", () => {
  afterEach(() => jest.restoreAllMocks());

  it("publishes guild commands, routes and removes only the owner's commands", async () => {
    const { client, setGuild } = setupClient();
    const manager = new DiscordCommandManager(client, "guild");
    const ping = command();
    const other = command("hello", "other");
    const controller = new AbortController();
    await manager.registerCommand(ping, controller.signal);
    await manager.registerCommand(other, new AbortController().signal);
    expect(setGuild).toHaveBeenLastCalledWith([
      { name: "ping", description: "Ping" }, { name: "hello", description: "Ping" },
    ]);
    await expect(manager.registerCommand(ping, controller.signal)).rejects.toThrow("already registered");
    await manager.unregisterPluginCommands("plugin");
    expect(manager.listCommands().map((entry) => entry.name)).toEqual(["hello"]);
    await manager.route({ commandName: "ping" } as ChatInputCommandInteraction);
    expect(ping.execute).not.toHaveBeenCalled();
    controller.abort();
    manager.clear();
    expect(manager.listCommands()).toEqual([]);
  });

  it("handles aborted registrations and publication failures", async () => {
    const { client, setGlobal } = setupClient();
    const manager = new DiscordCommandManager(client);
    const controller = new AbortController();
    controller.abort();
    await expect(manager.registerCommand(command(), controller.signal)).rejects.toThrow("aborted");
    setGlobal.mockRejectedValueOnce(new Error("failed"));
    await expect(manager.registerCommand(command(), new AbortController().signal)).rejects.toThrow("failed");
    expect(manager.listCommands()).toEqual([]);
    await manager.registerCommand(command(), new AbortController().signal);
    expect(manager.listCommands()).toHaveLength(1);
  });

  it("removes a command aborted during a pending publication", async () => {
    const { client, setGlobal } = setupClient();
    let finish!: () => void;
    setGlobal.mockImplementationOnce(() => new Promise<void>((resolve) => { finish = resolve; }));
    const manager = new DiscordCommandManager(client);
    const controller = new AbortController();
    const registration = manager.registerCommand(command(), controller.signal);
    await flush();
    controller.abort();
    expect(manager.listCommands()).toEqual([]);
    finish();
    await registration;
    await flush();
    expect(setGlobal).toHaveBeenLastCalledWith([]);
  });

  it("reports interaction errors and defers publication while disconnected", async () => {
    const { client } = setupClient();
    jest.mocked(client.isReady).mockReturnValue(false);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    const manager = new DiscordCommandManager(client);
    const broken = command();
    jest.mocked(broken.execute).mockRejectedValue(new Error("failed"));
    await manager.registerCommand(broken, new AbortController().signal);
    expect(warn).toHaveBeenCalled();
    const reply = jest.fn().mockResolvedValue(undefined);
    await manager.route({ commandName: "ping", user: { id: "1" }, guildId: null, reply } as unknown as ChatInputCommandInteraction);
    expect(error).toHaveBeenCalledWith("Discord command failed: ping");
    expect(reply).toHaveBeenCalledWith({ content: "Command failed.", ephemeral: true });
    await manager.route({ commandName: "ping", user: { id: "1" }, guildId: null, reply, replied: true } as unknown as ChatInputCommandInteraction);
    expect(reply).toHaveBeenCalledTimes(1);
  });
});
