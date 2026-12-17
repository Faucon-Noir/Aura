# Aura

## Core runtime

The in-memory core provides an `EventBus`, a `ProviderRegistry` and a
`RuntimeStateService`. Providers are registered with their platform-neutral
metadata; `ENABLED_PROVIDERS` selects their comma-separated IDs at startup
(default: `discord`; empty: none). Provider implementation and application
startup integration are separate work.

The event bus retains the last 100 events by default. Runtime metrics count
events received in the preceding minute and sum each enabled provider's
`commandCount` metadata. Dispose the runtime state when it is no longer needed
to release its event subscription. Reset clears plugin state and event counts,
but does not stop or reset providers.
