# Aura

## Core runtime

The in-memory core provides an `EventBus`, a `ProviderRegistry` and a
`RuntimeStateService`. Providers are registered with their platform-neutral
metadata; `ENABLED_PROVIDERS` selects their comma-separated IDs at startup
(default: `discord`; empty: none). The Discord provider is available for
registration; application startup integration remains separate work.

The event bus retains the last 100 events by default. Runtime metrics count
events received in the preceding minute and sum each enabled provider's
`commandCount` metadata. Dispose the runtime state when it is no longer needed
to release its event subscription. Reset clears plugin state and event counts,
but does not stop or reset providers.

## Discord provider

Set `DISCORD_TOKEN` in the backend environment when credentials are available.
Without it, the provider remains disconnected. `DISCORD_GUILD_ID` optionally
selects a development guild; otherwise commands are global. Synchronization
replaces all application commands in the selected scope, so that scope must be
dedicated to Aura. Commands are owned by plugins and removed when their
registration's abort signal is triggered. When disconnected, changes are kept
in memory and synchronized when the connection resumes.

Register `DiscordProviderModule` and its `metadata` with `ProviderRegistry`,
and pass the shared `EventBus` to `startAllProviders`. The plugin runtime and
application bootstrap will wire these components in later stories.

## Live events

`GET /api/events` streams `aura-event` notifications as SSE, with a retry delay
and heartbeat. `GET /api/events/history` returns the event bus's recent
in-memory history. Stream IDs are process-local; there is no replay guarantee
after a disconnection. Both endpoints use the configured API prefix.
