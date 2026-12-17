import { getErrorMessage } from "aura-shared";
import type { AuraProviderModule, ProviderInfo } from "aura-shared";

type ProviderMetadata = Pick<ProviderInfo, "type" | "metrics" | "details">;
type ProviderEntry = { module: AuraProviderModule; metadata: ProviderMetadata };

export class ProviderRegistry {
  private readonly providers = new Map<string, ProviderEntry>();
  private readonly started = new Set<AuraProviderModule>();
  private readonly enabled: Set<string>;

  constructor(enabledProviders = process.env.ENABLED_PROVIDERS ?? "discord") {
    this.enabled = new Set(enabledProviders.split(",").map((id) => id.trim()).filter(Boolean));
  }

  registerProvider(module: AuraProviderModule, metadata: ProviderMetadata): void {
    if (this.providers.has(module.id)) {
      throw new Error(`Provider already registered: ${module.id}`);
    }
    this.providers.set(module.id, { module, metadata });
  }

  async startAllProviders(coreContext: unknown): Promise<void> {
    const failures: string[] = [];
    await Promise.all(Array.from(this.providers.values()).map(async ({ module }) => {
      if (!this.enabled.has(module.id) || this.started.has(module)) return;
      try {
        await module.start(coreContext);
        this.started.add(module);
      } catch (error: unknown) {
        failures.push(`${module.id}: ${getErrorMessage(error)}`);
      }
    }));
    if (failures.length) throw new Error(`Provider startup failed: ${failures.join("; ")}`);
  }

  async stopAllProviders(): Promise<void> {
    const failures: string[] = [];
    await Promise.all(Array.from(this.started).map(async (module) => {
      try {
        await module.stop();
        this.started.delete(module);
      } catch (error: unknown) {
        failures.push(`${module.id}: ${getErrorMessage(error)}`);
      }
    }));
    if (failures.length) throw new Error(`Provider shutdown failed: ${failures.join("; ")}`);
  }

  getProviderInfoList(): ProviderInfo[] {
    return Array.from(this.providers.values(), ({ module, metadata }) => ({
      id: module.id,
      name: module.name,
      ...metadata,
      status: this.started.has(module) ? module.getStatus() : "disabled",
    }));
  }

  hasActiveProvider(id: string): boolean {
    const entry = this.providers.get(id);
    return !!entry && this.started.has(entry.module) && entry.module.getStatus() === "connected";
  }

  getProviderOperations<TOps = unknown>(id: string): TOps | undefined {
    if (!this.hasActiveProvider(id)) return undefined;
    return this.providers.get(id)?.module.getOperations() as TOps;
  }
}
