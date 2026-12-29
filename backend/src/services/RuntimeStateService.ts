import type { PluginInfo, RuntimeMetricsSummary } from "aura-shared";
import type { ProviderRegistry } from "../core/ProviderRegistry";
import type { EventBus } from "../events/EventBus";

export class RuntimeStateService {
	private readonly plugins = new Map<string, PluginInfo>();
	private eventTimes: number[] = [];
	private readonly unsubscribe: () => void;

	constructor(
		private readonly providers: ProviderRegistry,
		events: EventBus,
	) {
		this.unsubscribe = events.onAuraEvent(() => {
			const now = Date.now();
			this.pruneEvents(now);
			this.eventTimes.push(now);
		});
	}

	setPluginInfo(plugin: PluginInfo): void {
		this.plugins.set(plugin.id, plugin);
	}

	removePlugin(id: string): void {
		this.plugins.delete(id);
	}

	getPluginInfoList(): PluginInfo[] {
		return Array.from(this.plugins.values());
	}

	getMetrics(): RuntimeMetricsSummary {
		this.pruneEvents(Date.now());
		const providers = this.providers.getProviderInfoList();
		return {
			activeProviders: providers.filter(
				(provider) =>
					provider.status === "connected" || provider.status === "connecting",
			).length,
			connectedProviders: providers.filter(
				(provider) => provider.status === "connected",
			).length,
			activePlugins: this.getPluginInfoList().filter(
				(plugin) => plugin.status === "active",
			).length,
			commandCount: providers.reduce(
				(total, provider) =>
					provider.status === "disabled"
						? total
						: total + (provider.metrics.commandCount ?? 0),
				0,
			),
			eventsPerMinute: this.eventTimes.length,
		};
	}

	resetState(): void {
		this.plugins.clear();
		this.eventTimes = [];
	}

	dispose(): void {
		this.unsubscribe();
	}

	private pruneEvents(now: number): void {
		this.eventTimes = this.eventTimes.filter((time) => time > now - 60_000);
	}
}
