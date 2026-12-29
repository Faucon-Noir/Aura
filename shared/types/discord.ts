import type { ProviderStatus } from './provider';

export interface DiscordBotStatusInfo {
    status: ProviderStatus;
    bot: {
        id: string;
        username: string;
    } | null;
    guildCount: number;
    ping: number | null;
}

export interface GuildSummary {
    id: string;
    name: string;
    memberCount: number;
}

export interface CommandInfo {
    name: string;
    description: string;
    pluginId: string;
}

export interface DiscordCommandInteraction {
    userId: string;
    guildId: string | null;
    reply(content: string): Promise<void>;
}

export interface DiscordCommand extends CommandInfo {
    execute(interaction: DiscordCommandInteraction): Promise<void>;
}

export interface DiscordCommandSignal {
    readonly aborted: boolean;
    addEventListener(type: 'abort', listener: () => void, options?: { once: boolean }): void;
    removeEventListener(type: 'abort', listener: () => void): void;
}

export interface DiscordProviderOperations {
    registerCommand(command: DiscordCommand, signal: DiscordCommandSignal): Promise<void>;
    unregisterPluginCommands(pluginId: string): Promise<void>;
    listCommands(): Promise<CommandInfo[]>;
    listGuilds(): Promise<GuildSummary[]>;
    getBotStatus(): Promise<DiscordBotStatusInfo>;
}