export interface RuntimeMetricsSummary {
    activeProviders: number;
    connectedProviders: number;
    activePlugins: number;
    commandCount: number;
    eventsPerMinute: number;
}

export interface HealthResponse {
    status: string;
    uptime: number;
    metrics: RuntimeMetricsSummary;
    activeProviders: number;
}
