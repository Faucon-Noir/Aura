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

export interface DiscordProviderOperations {
    registerCommand(command: CommandInfo): Promise<void>;
    unregisterPluginCommands(pluginId: string): Promise<void>;
    listCommands(): Promise<CommandInfo[]>;
    listGuilds(): Promise<GuildSummary[]>;
    getBotStatus(): Promise<DiscordBotStatusInfo>;
}