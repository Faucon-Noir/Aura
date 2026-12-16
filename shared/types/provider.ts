export type ProviderStatus = 'disconnected' | 'connecting' | 'connected' | 'disabled' | 'error';

export interface ProviderInfo {
    id: string;
    name: string;
    type: string;
    status: ProviderStatus;
    metrics: Record<string, number>;
    details: Record<string, unknown>;
}

export interface AuraProviderModule<TOps = unknown> {
    id: string;
    name: string;
    start(coreContext: unknown): Promise<void>;
    stop(): Promise<void>;
    getStatus(): ProviderStatus;
    getOperations(): TOps;
}