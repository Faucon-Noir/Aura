import type { Client, ChatInputCommandInteraction } from "discord.js";
import type { CommandInfo, DiscordCommand, DiscordCommandSignal } from "aura-shared";

type Entry = { command: DiscordCommand; signal: DiscordCommandSignal; abort: () => void };

export class DiscordCommandManager {
  private readonly commands = new Map<string, Entry>();
  private syncQueue: Promise<void> = Promise.resolve();

  constructor(private readonly client: Client, private readonly guildId?: string) {}

  async registerCommand(command: DiscordCommand, signal: DiscordCommandSignal): Promise<void> {
    if (signal.aborted) throw new Error("Cannot register a command with an aborted signal");
    if (this.commands.has(command.name)) throw new Error(`Command already registered: ${command.name}`);
    const entry: Entry = {
      command,
      signal,
      abort: () => {
        this.remove(command.name);
        void this.syncWithDiscord().catch(() => console.error("Discord command synchronization failed after abort"));
      },
    };
    this.commands.set(command.name, entry);
    signal.addEventListener("abort", entry.abort, { once: true });
    try {
      await this.syncWithDiscord();
    } catch (error) {
      if (this.commands.get(command.name) === entry) this.remove(command.name);
      throw error;
    }
  }

  async unregisterPluginCommands(pluginId: string): Promise<void> {
    for (const [name, entry] of this.commands) {
      if (entry.command.pluginId === pluginId) this.remove(name);
    }
    await this.syncWithDiscord();
  }

  listCommands(): CommandInfo[] {
    return Array.from(this.commands.values(), ({ command: { name, description, pluginId } }) => ({
      name, description, pluginId,
    }));
  }

  async route(interaction: ChatInputCommandInteraction): Promise<void> {
    const entry = this.commands.get(interaction.commandName);
    if (!entry || entry.signal.aborted) return;
    try {
      await entry.command.execute({
        userId: interaction.user.id,
        guildId: interaction.guildId,
        reply: async (content) => { await interaction.reply(content); },
      });
    } catch {
      console.error(`Discord command failed: ${interaction.commandName}`);
      if (!interaction.replied && !interaction.deferred) {
        try {
          await interaction.reply({ content: "Command failed.", ephemeral: true });
        } catch {
          console.error("Failed to reply to Discord interaction");
        }
      }
    }
  }

  syncWithDiscord(): Promise<void> {
    const operation = this.syncQueue.catch(() => {}).then(async () => {
      if (!this.client.isReady()) {
        console.warn("Discord commands will synchronize when the client is ready");
        return;
      }
      const commands = this.listCommands().map(({ name, description }) => ({ name, description }));
      if (this.guildId) {
        const guild = await this.client.guilds.fetch(this.guildId);
        await guild.commands.set(commands);
      } else {
        await this.client.application.commands.set(commands);
      }
    });
    this.syncQueue = operation;
    return operation;
  }

  clear(): void {
    for (const name of this.commands.keys()) this.remove(name);
  }

  private remove(name: string): void {
    const entry = this.commands.get(name);
    if (!entry) return;
    entry.signal.removeEventListener("abort", entry.abort);
    this.commands.delete(name);
  }
}
