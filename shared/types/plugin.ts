export type PluginStatus = 'discovered' | 'loading' | 'active' | 'disabled' | 'blocked' | 'error';

export interface PluginManifest {
    id: string;
    name: string;
    version: string;
    description: string;
    main: string;
    auraVersion: string;
    requiredProviders: string[];
    permissions: string[];
}

export interface PluginInfo {
    id: string;
    name: string;
    version: string;
    description: string;
    status: PluginStatus;
    requiredProviders: string[];
    permissions: string[];
    error?: string;
}

export interface PluginContext {
    providers: {
        get<TOps = unknown>(providerId: string): TOps | undefined;
    };
}

export interface AuraPlugin {
    onLoad(context: PluginContext): void | Promise<void>;
    onEnable?(context: PluginContext): void | Promise<void>;
    onDisable?(context: PluginContext): void | Promise<void>;
    onUnload?(context: PluginContext): void | Promise<void>;
}