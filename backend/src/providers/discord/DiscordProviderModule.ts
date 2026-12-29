import { Client, Events, GatewayIntentBits } from "discord.js";
import type { Interaction } from "discord.js";
import { AuraEventType } from "aura-shared";
import type {
  AuraProviderModule, DiscordProviderOperations, ProviderStatus,
} from "aura-shared";
import { EventBus } from "../../events/EventBus";
import { DiscordCommandManager } from "./DiscordCommandManager";

export class DiscordProviderModule implements AuraProviderModule<DiscordProviderOperations> {
  readonly id = "discord";
  readonly name = "Discord";
  private readonly commands: DiscordCommandManager;
  private status: ProviderStatus = "disconnected";
  private events?: EventBus;
  private started = false;

  constructor(
    private readonly client = new Client({ intents: [GatewayIntentBits.Guilds] }),
    guildId = process.env.DISCORD_GUILD_ID,
  ) {
    this.commands = new DiscordCommandManager(client, guildId);
  }

  get metadata() {
    const commands = this.commands;
    return {
      type: "discord",
      get metrics(): Record<string, number> { return { commandCount: commands.listCommands().length }; },
      details: {},
    };
  }

  async start(coreContext: unknown): Promise<void> {
    if (!(coreContext instanceof EventBus)) throw new TypeError("Discord provider requires an EventBus");
    if (this.started) throw new Error("Discord provider already started");
    this.events = coreContext;
    this.started = true;
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
      console.warn("Discord provider is disconnected: DISCORD_TOKEN is not configured");
      this.setStatus("disconnected");
      return;
    }
    this.client.on(Events.ClientReady, this.onReady);
    this.client.on(Events.InteractionCreate, this.onInteraction);
    this.client.on(Events.GuildCreate, this.onGuildCreate);
    this.client.on(Events.GuildDelete, this.onGuildDelete);
    this.client.on(Events.ShardDisconnect, this.onDisconnect);
    this.client.on(Events.ShardResume, this.onReady);
    this.client.on(Events.Error, this.onError);
    this.setStatus("connecting");
    try {
      await this.client.login(token);
    } catch {
      this.detach();
      await this.client.destroy();
      this.started = false;
      this.setStatus("error");
      throw new Error("Discord connection failed");
    }
  }

  async stop(): Promise<void> {
    this.detach();
    this.commands.clear();
    await this.client.destroy();
    this.started = false;
    this.setStatus("disconnected");
  }

  getStatus(): ProviderStatus { return this.status; }

  getOperations(): DiscordProviderOperations {
    return {
      registerCommand: (command, signal) => this.commands.registerCommand(command, signal),
      unregisterPluginCommands: (pluginId) => this.commands.unregisterPluginCommands(pluginId),
      listCommands: async () => this.commands.listCommands(),
      listGuilds: async () => Array.from(this.client.guilds.cache.values(), (guild) => ({
        id: guild.id, name: guild.name, memberCount: guild.memberCount,
      })),
      getBotStatus: async () => ({
        status: this.status,
        bot: this.client.user ? { id: this.client.user.id, username: this.client.user.username } : null,
        guildCount: this.client.guilds.cache.size,
        ping: this.client.isReady() ? this.client.ws.ping : null,
      }),
    };
  }

  private setStatus(status: ProviderStatus): void {
    this.status = status;
    this.events?.emitAuraEvent({
      type: AuraEventType.ProviderStatus,
      payload: { providerId: this.id, status },
      timestamp: new Date(),
    });
  }

  private readonly onReady = (): void => {
    this.setStatus("connected");
    void this.commands.syncWithDiscord().catch(() => console.error("Discord command synchronization failed on ready"));
  };

  private readonly onInteraction = (interaction: Interaction): void => {
    if (interaction.isChatInputCommand()) void this.commands.route(interaction);
  };

  private readonly onGuildCreate = (guild: { id: string }): void => this.guildEvent("joined", guild.id);
  private readonly onGuildDelete = (guild: { id: string }): void => this.guildEvent("left", guild.id);
  private readonly onDisconnect = (): void => this.setStatus("disconnected");
  private readonly onError = (): void => {
    console.error("Discord client error");
    this.setStatus("error");
  };

  private guildEvent(action: string, guildId: string): void {
    this.events?.emitAuraEvent({
      type: AuraEventType.ProviderEvent,
      payload: { providerId: this.id, action, guildId },
      timestamp: new Date(),
    });
  }

  private detach(): void {
    this.client.off(Events.ClientReady, this.onReady);
    this.client.off(Events.InteractionCreate, this.onInteraction);
    this.client.off(Events.GuildCreate, this.onGuildCreate);
    this.client.off(Events.GuildDelete, this.onGuildDelete);
    this.client.off(Events.ShardDisconnect, this.onDisconnect);
    this.client.off(Events.ShardResume, this.onReady);
    this.client.off(Events.Error, this.onError);
  }
}
