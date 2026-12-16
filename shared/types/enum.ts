export enum AuraEventType {
    ProviderStatus = 'provider.status',
    ProviderEvent = 'provider.event',
    ProviderError = 'provider.error',
    PluginLoaded = 'plugin.loaded',
    PluginUpdated = 'plugin.updated',
    PluginUnloaded = 'plugin.unloaded',
    PluginError = 'plugin.error',
    PluginAction = 'plugin.action',
    PluginActionResponse = 'plugin.action.response',
    PluginActionError = 'plugin.action.error',
    PluginEvent = 'plugin.event',
    PluginRemoved = 'plugin.removed',
}