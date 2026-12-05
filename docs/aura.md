# Plan d'Implémentation Multi-Agents – AURA (Architecture 3 Tiers : Core -> Modules Intermédiaires -> Plugins Hot-Reload)

## 1. Contexte, Architecture en 3 Niveaux et Règles d'Or pour les Agents

Ce plan traduit `docs/prepa.md`, le découpage en **3 niveaux découplés** et les conventions du monorepo (`backend`, `frontend`, `shared`) en un backlog d'User Stories (US) et de Tasks atomiques, exécutables par un ou plusieurs agents.

### Architecture en 3 Niveaux (Découplage total du Core vis-à-vis de Discord)

1. **Niveau 1 – Le Core AURA (Bas niveau, agnostique de toute plateforme)** :
   - Ne dépend ni de `discord.js`, ni de Twitch, ni de TeamSpeak.
   - Gère l'`EventBus` interne, le `ProviderRegistry` / `ServiceRegistry` (exposition et consommation de capacités entre niveaux), le `RuntimeState` en mémoire, le serveur HTTP Express/`tsoa`, le flux SSE et le moteur de plugins.
2. **Niveau 2 – Les Modules Intermédiaires / Providers (Ex: Discord, Twitch, TeamSpeak — Parallélisables & Déconnectables)** :
   - Plugins/Modules de bas niveau connectés au Core mais déconnectables et remplaçables à volonté.
   - **Multi-modules en parallèle** : Plusieurs modules de niveau intermédiaire peuvent tourner simultanément (ex. `discord` + `twitch` + `teamspeak`, ou `twitch` + `teamspeak`, ou `discord` seul, ou aucun).
   - **Cycle de vie** : Un redémarrage du Core est autorisé pour l'ajout, le retrait ou le changement d'un module de niveau intermédiaire.
   - **Rôle** : Implémentent les méthodes et opérations de base de leur plateforme respective (dans le cas de Discord : connexion `discord.js`, serveurs, enregistrement/retrait de Slash Commands, routage d'interactions ; dans le cas de TeamSpeak/Twitch : leurs méthodes propres) et les rendent disponibles et exploitables par les plugins de haut niveau via le `ProviderRegistry`.
3. **Niveau 3 – Les Plugins de Haut Niveau (Fonctionnels, Intégration à Chaud sans redémarrage)** :
   - Plugins métier situés dans `plugins/` (ex. `plugins/ping`), découverts et surveillés à chaud (`Chokidar`) **sans aucun redémarrage**.
   - Déclarent dans leur `manifest.json` les modules intermédiaires requis (ex. `"requiredProviders": ["discord"]`).
   - Exploiten via `context.providers.get<DiscordProviderOperations>("discord")` les méthodes de base exposées par les modules de Niveau 2 actifs. Si un module intermédiaire requis est absent ou débranché, le plugin de haut niveau passe en état `blocked` sans faire planter le Core.

```mermaid
flowchart TB
    subgraph L3[Niveau 3 : Plugins de Haut Niveau - Hot-Reload sans restart]
        P_PING[Plugin Ping]
        P_FUTURE[Autres Plugins Métier...]
    end

    subgraph L2[Niveau 2 : Modules Intermédiaires / Providers - Parallélisables, restart autorisé]
        MOD_DISCORD[Module Discord]
        MOD_TWITCH[Module Twitch - parallèle/futur]
        MOD_TS[Module TeamSpeak - parallèle/futur]
    end

    subgraph L1[Niveau 1 : Core AURA - Plus bas niveau, agnostique]
        CORE[Aura Core & RuntimeState]
        PR[Provider & Service Registry]
        EB[EventBus Interne]
        PM[Plugin Manager & Chokidar Watcher]
        API[API REST tsoa + SSE]
    end

    P_PING -->|exploite les opérations de base| PR
    P_FUTURE -->|exploite les opérations de base| PR
    MOD_DISCORD -->|expose méthodes Discord| PR
    MOD_TWITCH -.->|expose méthodes Twitch| PR
    MOD_TS -.->|expose méthodes TeamSpeak| PR
    PM --> L3
    CORE --> PR
    CORE --> EB
    CORE --> PM
    CORE --> API
```

### Contraintes & Règles strictes à respecter par tous les agents

1. **Périmètre strict** : *Keep changes limited to the requested behavior. Do not introduce a new persistence system, restructure all services, or repair unrelated lifecycle issues as part of routine work.*
2. **Concision** : Privilégier des implémentations minimales, directes et lisibles sans sur-abstraction inutile.
3. **Zéro persistance métier** : Aucune base de données (SQL, NoSQL, Redis, fichier JSON d'état), aucun `localStorage` pour les données métier côté Frontend. Tout l'état vit en mémoire sur la durée de la session.
4. **Fichiers générés & ignorés** :
   - Ne **jamais** modifier manuellement `backend/src/routes.ts`, `backend/src/swagger.json`, `backend/tsoa.json`, ni `frontend/src/api/**`.
   - Toujours passer par `pnpm --filter aura-backend run tsoa:gen:backend` (backend seul) ou `pnpm run tsoa:gen` (backend + client Axios frontend).
   - Ne **jamais** modifier les fichiers `.github/instructions/**`.
5. **Qualité & Tests (Seuil 85%)** :
   - Chaque US inclut ses tests unitaires (Jest côté Backend, Vitest côté Frontend/Shared).
   - Le seuil d'acceptation de couverture est fixé à **85%** (branches, functions, lines, statements) dans `backend/jest.config.cjs` et `backend/src/scripts/checkCoverage.ts`.
6. **Architecture Frontend retenue (Plan A)** :
   - **Hooks React locaux + Provider SSE** : Zéro dépendance externe de cache, état local `useState`/`useEffect` dans un hook dédié par page (`hook.ts`) invalidé par `useAuraStream()`.
   - *(L'alternative Plan B avec TanStack Query est conservée en fin de document dans une section « Pistes à étudier ultérieurement »).*

---

## 2. Vue d'ensemble des Dépendances et Parallélisation Multi-Agents

```mermaid
flowchart TD
    US1[US-01: Dépendances, Contrats 3-Tiers & Seuil 85%]
    US2[US-02: Core Niveau 1 - EventBus, ProviderRegistry & RuntimeState]
    US3[US-03: Niveau 2 - Module Intermédiaire Discord déconnectable]
    US4[US-04: Niveau 3 - Plugin Runtime Hot-Reload + Plugin Ping]
    US5[US-05: Core SSE Service & Diffusion Temps Réel]
    US6[US-06: API REST tsoa, Routeur Plugins & Client OpenAPI]
    US7[US-07: Socle Frontend - Thème, Navigation, i18n, API]
    US8[US-08: Provider SSE AuraStreamProvider & Hook useAuraStream]
    US9[US-09: Pages Dashboard & Plugins avec Hooks Locaux]
    US10[US-10: Pages Discord/Providers & Events avec Hooks Locaux]

    US1 --> US2
    US1 --> US7
    US2 --> US3
    US2 --> US4
    US2 --> US5
    US3 --> US4
    US3 --> US6
    US4 --> US6
    US5 --> US6
    US6 --> US8
    US7 --> US8
    US8 --> US9
    US8 --> US10
```

### Répartition recommandée par Vagues (Exécution Multi-Agents)

- **Vague 1 (Fondations & Dépendances)** : `US-01` (Agent 1)
- **Vague 2 (Core Niveau 1 & Socle UI en parallèle)** : `US-02` (Agent Backend Core) + `US-07` (Agent Frontend)
- **Vague 3 (Niveau 2 Discord, SSE & Niveau 3 Hot-Reload)** : `US-03` (Agent Module Discord) + `US-05` (Agent SSE) -> puis `US-04` (Agent Plugin Runtime Niveau 3)
- **Vague 4 (Contrat API & Génération)** : `US-06` (Agent API/OpenAPI)
- **Vague 5 (Implémentation Frontend – Hooks React locaux + SSE)** : `US-08`, puis en parallèle `US-09` (Agent UI 1) et `US-10` (Agent UI 2).

---

## PARTIE 1 – SOCLE PARTAGÉ & BACKEND 3-TIERS

### US-01 : Installation des dépendances, Contrats partagés 3-Tiers (`aura-shared`) et seuil de couverture à 85%

**En tant que** développeur AURA,  
**Je veux** installer l'ensemble des dépendances requises par le monorepo (Core et module intermédiaire Discord), disposer dans `aura-shared` des contrats distinguant le Core (Niveau 1), le Module Intermédiaire Discord (Niveau 2) et les Plugins de Haut Niveau à chaud (Niveau 3), et configurer le seuil de couverture à 85%,  
**Afin de** garantir un socle prêt à compiler pour tous les agents, avec un découplage total du Core vis-à-vis de Discord.

#### Tasks (`US-01`)

- **TASK-01.1 (Installation des dépendances du monorepo)** :
  - **Backend (`backend/package.json`)** :
    - Dépendances Core (Niveau 1 & Niveau 3) : `zod` (validation des manifestes de plugins), `chokidar` (surveillance à chaud du dossier `plugins/`), `pino` (logger structuré vers stdout).
    - Dépendance Module Intermédiaire Discord (Niveau 2 – unique provider implémenté dans un premier temps) : `discord.js` (client Gateway, REST et SlashCommandBuilder).
    - Commande : `pnpm --filter aura-backend add zod chokidar pino discord.js`
  - **Frontend (`frontend/package.json`)** : Aucune dépendance supplémentaire requise (le Plan A repose sur les hooks React natifs, Axios et `EventSource`).
  - **Shared (`shared/package.json`)** : Aucune dépendance externe requise (types TypeScript purs, zéro couplage à `discord.js`).
- **TASK-01.2 (`shared/types/events.ts`)** : Définir `AuraEventEnum` (`provider.status`, `provider.event`, `plugin.loaded`, `plugin.updated`, `plugin.unloaded`, `plugin.error`), `AuraEvent` (événements internes) et `AuraSseEvent` (`id`, `type`, `payload`, `timestamp`).
- **TASK-01.3 (`shared/types/provider.ts` & `shared/types/discord.ts`)** :
  - Définir le contrat générique de **Niveau 2 (Module Intermédiaire)** : `ProviderStatus` (`disconnected` | `connecting` | `connected` | `disabled` | `error`), `ProviderInfo` (`id`, `name`, `type`, `status`, `metrics`, `details`), et l'interface `AuraProviderModule<TOps = unknown>` (`id`, `name`, `start(coreContext)`, `stop()`, `getStatus()`, `getOperations(): TOps`).
  - Définir les contrats spécifiques des opérations de base Discord (`DiscordProviderOperations` : `registerCommand`, `unregisterPluginCommands`, `listCommands`, `listGuilds`, `getBotStatus`), `DiscordBotStatusInfo`, `GuildSummary` et `CommandInfo` (`name`, `description`, `pluginId`).
- **TASK-01.4 (`shared/types/plugin.ts` & `shared/types/api.ts`)** :
  - Définir le contrat de **Niveau 3 (Plugin Haut Niveau)** : `PluginStatus` (`discovered` | `loading` | `active` | `disabled` | `blocked` | `error`), `PluginManifest` (incluant `requiredProviders: string[]` ex. `["discord"]`, et `permissions: string[]`), `PluginInfo`, et les interfaces `AuraPlugin` (`onLoad`, `onEnable`, `onDisable`, `onUnload`) et `PluginContext` (donnant accès aux opérations des modules intermédiaires via `context.providers.get<T>(providerId)`).
  - Définir `HealthResponse` et `RuntimeMetricsSummary` (providers actifs/connectés, plugins actifs, commandes, événements/min).
- **TASK-01.5 (`shared/index.ts`)** : Exporter tous les types et helpers, et compiler `aura-shared` (`pnpm --filter aura-shared run build`).
- **TASK-01.6 (`backend/jest.config.cjs` & `backend/src/scripts/checkCoverage.ts`)** : Abaisser le seuil de couverture de `90` à `85` dans `jest.config.cjs` (`coverageThreshold.global`) et dans `checkCoverage.ts` (`minimumCoverage = 85`).

**Critères d'acceptation** :

- Les dépendances (`zod`, `chokidar`, `pino`, `discord.js`) sont installées dans `backend/package.json`.
- `pnpm --filter aura-shared run build` compile sans aucune dépendance à `discord.js`.
- `checkCoverage.ts` et `jest.config.cjs` vérifient 85% sur les 4 métriques.

---

### US-02 : Core AURA Niveau 1 (EventBus, ProviderRegistry multi-modules et RuntimeState agnostiques)

**En tant que** noyau AURA (Niveau 1),  
**Je veux** disposer d'un bus d'événements interne typé, d'un `ProviderRegistry` capable d'héberger zéro, un ou plusieurs modules de niveau intermédiaire en parallèle (avec redémarrage autorisé pour leur ajout/retrait), et d'un gestionnaire d'état mémoire centralisé,  
**Afin que** le Core fonctionne de manière totalement découplée de Discord ou de tout autre protocole.

#### Tasks (`US-02`)

- **TASK-02.1 (`backend/src/events/EventBus.ts`)** : Implémenter le bus d'événements interne autour d'`EventEmitter` (`emitAuraEvent`, `onAuraEvent`, `offAuraEvent`, historique circulaire léger en mémoire des N derniers événements pour la page Events, et nettoyage par `AbortSignal`).
- **TASK-02.2 (`backend/src/core/ProviderRegistry.ts`)** : Implémenter le registre des modules de **Niveau 2** (`registerProvider`, `startAllProviders`, `stopAllProviders`, `getProviderInfoList`, `getProviderOperations<T>(providerId)`, `hasActiveProvider(providerId)`). Permettre d'activer plusieurs modules en parallèle via configuration (`ENABLED_PROVIDERS=discord` par défaut dans un premier temps, extensible ultérieurement).
- **TASK-02.3 (`backend/src/services/RuntimeStateService.ts`)** : Implémenter l'état en mémoire agrégeant les `ProviderInfo` (Niveau 2), les `PluginInfo` (Niveau 3), le compteur glissant d'événements/min `RuntimeMetrics` et `resetState()`.
- **TASK-02.4 (`backend/tests/services/CoreLevel1.test.ts`)** : Tester l'`EventBus`, l'auto-désabonnement via `AbortSignal`, le fonctionnement du `ProviderRegistry` avec 0 module, 1 module (`discord`) et plusieurs modules simulés en parallèle, ainsi que le calcul d'événements/minute (couverture >= 85%).

**Critères d'acceptation** :

- Le Core Niveau 1 n'importe jamais `discord.js` et démarre normalement même sans aucun provider de Niveau 2.
- Plusieurs providers de Niveau 2 peuvent coexister en parallèle et exposer leurs opérations respectives.
- Couverture Jest >= 85% sur les fichiers créés.

---

### US-03 : Module Intermédiaire Discord (Niveau 2 – Déconnectable et remplaçable)

**En tant que** module de niveau intermédiaire `discord` (Niveau 2),  
**Je veux** m'enregistrer dans le `ProviderRegistry` du Core et implémenter les opérations de base Discord (`discord.js`, gestion des Slash Commands, routage des interactions, lecture des serveurs),  
**Afin que** les plugins de haut niveau (Niveau 3) puissent exploiter les méthodes de Discord tout en gardant Discord remplaçable ou déconnectable du Core.

#### Tasks (`US-03`)

- **TASK-03.1 (`backend/src/providers/discord/DiscordProviderModule.ts`)** : Implémenter `AuraProviderModule<DiscordProviderOperations>` (`id: "discord"`), encapsulant le client `discord.js` (`start()`, `stop()`, `getStatus()`, `getOperations()`), gérant l'absence de `DISCORD_TOKEN` en mode dégradé (`disconnected` propre sans crash) et émettant `provider.status` / `provider.event` sur l'`EventBus` du Core.
- **TASK-03.2 (`backend/src/providers/discord/DiscordCommandManager.ts` & `InteractionRouter.ts`)** : Implémenter les méthodes de base Discord exposées aux plugins de haut niveau (`registerPluginCommand` lié à l'`AbortSignal` du plugin appelant, `unregisterPluginCommands`, `syncWithDiscord` avec support `DISCORD_GUILD_ID`, `listCommands`, `listGuilds`) et router les interactions `ChatInputCommandInteraction` avec isolation `try/catch`.
- **TASK-03.3 (`backend/tests/services/DiscordProviderModule.test.ts`)** : Tester avec des mocks `discord.js` le démarrage/arrêt du module intermédiaire Discord, le mode sans token, l'exposition des opérations dans `ProviderRegistry`, l'enregistrement/retrait automatique des commandes d'un plugin de Niveau 3 via son `AbortSignal` et le routage d'une interaction `/ping` (couverture >= 85%).

**Critères d'acceptation** :

- Le module Discord est intégralement contenu dans `backend/src/providers/discord/` et peut être débranché du `ProviderRegistry` sans impacter le Core.
- Les commandes enregistrées par un plugin de Niveau 3 sont automatiquement purgées dès que ce plugin est désactivé ou déchargé.
- Couverture Jest >= 85%.

---

### US-04 : Plugin Runtime de Haut Niveau (Niveau 3 – Hot-Reload) et Plugin MVP `ping`

**En tant qu'** administrateur AURA,  
**Je veux** que les plugins de haut niveau situés dans `plugins/` soient découverts, validés (Zod), chargés, activés, désactivés, rechargés transactionnellement et déchargés **à chaud sans redémarrer**, en résolvant leurs dépendances aux modules de Niveau 2 (`requiredProviders`),  
**Afin d'** ajouter ou retirer à chaud des fonctionnalités telles que `/ping` qui consomment les opérations de base du module Discord.

#### Tasks (`US-04`)

- **TASK-04.1 (`backend/src/core/ManifestValidator.ts`)** : Valider `manifest.json` avec Zod (champs `id`, `name`, `version`, `description`, `main`, `auraVersion`, `requiredProviders`, `permissions` dans la liste blanche) et vérifier la compatibilité de version avec le Core.
- **TASK-04.2 (`backend/src/core/PluginRegistry.ts` & `PluginLoader.ts`)** : Gérer le registre en mémoire des plugins de Niveau 3, vérifier la disponibilité des `requiredProviders` auprès du `ProviderRegistry` (statut `blocked` si un module intermédiaire requis comme `discord` est absent/désactivé), charger dynamiquement le point d'entrée JS en contournant le cache de module, et fournir un `PluginContext` scopé avec `AbortController` et accès `context.providers.get(...)`.
- **TASK-04.3 (`backend/src/core/PluginManager.ts`)** : Implémenter le cycle de vie complet à chaud (`discoverAndLoad`, `enablePlugin`, `disablePlugin`, `unloadPlugin`, `reloadPlugin`). Garantir que `reloadPlugin` est **transactionnel** (prépare et initialise la nouvelle instance avant de basculer et décharger l'ancienne ; restaure l'ancienne en cas d'échec) et nettoie systématiquement commandes, listeners et timers via l'`AbortController`.
- **TASK-04.4 (`backend/src/core/PluginWatcher.ts`)** : Surveiller le dossier `plugins/` (configurable via `PLUGINS_DIR`) avec `chokidar`, ignorer les dossiers temporaires/staging (ex. préfixés par `.` ou `_tmp`), appliquer un debounce de 600 ms et déclencher chargement, rechargement ou déchargement complet lors de la suppression d'un dossier.
- **TASK-04.5 (`plugins/ping/manifest.json` & `plugins/ping/dist/index.js`)** : Créer le plugin de haut niveau MVP `ping` (externe au workspace pnpm, déclarant `"requiredProviders": ["discord"]`) qui consomme les opérations du module intermédiaire `discord` dans `onLoad` pour enregistrer `/ping` et répondre `"Pong from AURA!"`.
- **TASK-04.6 (`backend/tests/services/PluginRuntime.test.ts`)** : Tester tous les cas critiques : ajout du plugin `ping` à chaud, suppression à chaud, rechargement transactionnel réussi, rechargement avec erreur (rollback ou passage en statut `error` sans bloquer le Core), passage en statut `blocked` lorsque le module intermédiaire `discord` est débranché, et absence de listeners/commandes résiduels après `unload` (couverture >= 85%).

**Critères d'acceptation** :

- Le scénario MVP de `prepa.md` (section 11) passe intégralement à chaud sans redémarrer AURA.
- Si le module intermédiaire `discord` est retiré au démarrage, le plugin `ping` passe proprement en statut `blocked` sans erreur non gérée.
- Couverture Jest >= 85%.

---

### US-05 : Service SSE (`SseService`) et Contrôleur de flux temps réel

**En tant que** client Frontend,  
**Je veux** m'abonner au flux Server-Sent Events (`/api/events`) alimenté par l'`EventBus` du Core,  
**Afin de** recevoir en temps réel les notifications des Providers de Niveau 2 (`provider.status`, `provider.event`) et des Plugins de Niveau 3 (`plugin.updated`, `plugin.error`) avec heartbeat et nettoyage automatique des connexions.

#### Tasks (`US-05`)

- **TASK-05.1 (`backend/src/services/SseService.ts`)** : Implémenter `SseService` selon les conventions `backend-architecture.instructions.md` : souscription à l'`EventBus`, création d'un flux `PassThrough` par client, directive `retry: 5000`, heartbeat commentaire toutes les 30s, identifiant d'événement incrémental, formatage SSE (`event: aura-event` avec payload JSON `AuraSseEvent`), et méthode `closeAll()` pour l'arrêt propre.
- **TASK-05.2 (`backend/src/controllers/EventsController.ts`)** : Créer le contrôleur tsoa `@Route("events")` avec `GET /` (`@Produces("text/event-stream")`), configuration des headers (`Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`), nettoyage du flux sur `req.on("close")`, et `GET /history` pour récupérer les derniers événements en mémoire.
- **TASK-05.3 (`backend/tests/services/SseService.test.ts` & `backend/tests/controllers/EventsController.test.ts`)** : Tester l'abonnement de multiples clients, le heartbeat (fake timers), la diffusion des événements `EventBus`, l'historique en mémoire et la fermeture propre des flux (couverture >= 85%).

**Critères d'acceptation** :

- Aucun handle ou timer ouvert après fermeture des connexions (`--detectOpenHandles` vert).
- Couverture Jest >= 85%.

---

### US-06 : Contrôleurs API REST (`tsoa`), Routeur dynamique des Plugins et Génération OpenAPI

**En tant que** client Frontend,  
**Je veux** consommer une API REST documentée par OpenAPI (Santé du Core, État des Providers de Niveau 2 et du module Discord, Administration à chaud des Plugins de Niveau 3, Événements) et son client Axios généré, ainsi qu'un routeur dynamique `/api/plugins/:pluginId/*`,  
**Afin d'** administrer les 3 niveaux d'AURA de manière typée.

#### Tasks (`US-06`)

- **TASK-06.1 (`backend/src/controllers/HealthController.ts` & `BotController.ts`)** :
  - `GET /api/health` -> retourne `HealthResponse` (statut du Core, uptime, métriques runtime, nombre de providers Niveau 2 actifs).
  - `GET /api/bot/providers` -> retourne la liste des modules intermédiaires de Niveau 2 (`ProviderInfo[]`, ex. `discord` et tout autre module parallèle actif).
  - `GET /api/bot/status`, `GET /api/bot/guilds`, `GET /api/bot/commands` -> interrogent le module intermédiaire `discord` via le `ProviderRegistry` (retournent un état `disabled`/`null` et des listes vides si le module `discord` est débranché du Core).
- **TASK-06.2 (`backend/src/controllers/PluginsController.ts`)** :
  - `GET /api/plugins` -> liste des plugins de Niveau 3 (`PluginInfo[]`).
  - `GET /api/plugins/{id}` -> détail d'un `PluginInfo | null`.
  - `POST /api/plugins/{id}/enable` -> active le plugin à chaud et retourne `PluginInfo`.
  - `POST /api/plugins/{id}/disable` -> désactive le plugin à chaud et retourne `PluginInfo`.
  - `POST /api/plugins/{id}/reload` -> recharge le plugin à chaud et retourne `PluginInfo`.
- **TASK-06.3 (`backend/src/plugins/PluginRouter.ts` & `backend/src/index.ts`)** : Monter le routeur Express dynamique `/api/plugins/:pluginId/*` pour les handlers HTTP enregistrés par les plugins de Niveau 3 actifs, et connecter le démarrage des 3 niveaux (`AuraCore.start()`) dans `backend/src/index.ts`.
- **TASK-06.4 (Génération OpenAPI & Client Axios)** : Exécuter `pnpm run tsoa:gen` pour régénérer `backend/src/swagger.json`, `backend/src/routes.ts` et le client Axios dans `frontend/src/api/`.
- **TASK-06.5 (`backend/tests/controllers/*.test.ts` & `backend/tests/utils/ApiFailureModes.test.ts`)** : Écrire les tests unitaires des contrôleurs (y compris lorsque le provider Discord est déconnecté/absent) et du routeur dynamique, et valider `pnpm run ci:backend` (couverture >= 85%).

**Critères d'acceptation** :

- `pnpm run tsoa:gen` génère sans erreur les routes Express et le client Axios dans `frontend/src/api/`.
- `pnpm --filter aura-backend run test:ci` passe avec >= 85% sur chaque fichier.

---

## PARTIE 2 – FRONTEND (Hooks React Locaux + Provider SSE)

*(Conforme à `frontend-architecture.instructions.md` — Zéro dépendance supplémentaire, état local par page, 4 vues : Dashboard, Plugins, Discord, Events)*

### US-07 : Socle Frontend (Routes, Navigation, i18n, Clients API Axios)

**En tant qu'** utilisateur de l'interface web AURA,  
**Je veux** naviguer entre les 4 vues principales (`Dashboard`, `Plugins`, `Discord`, `Events`), voir l'état de connexion SSE dans le Header et disposer des traductions et clients API centralisés,  
**Afin d'** avoir une structure d'application cohérente avec `frontend-architecture.instructions.md`.

#### Tasks (`US-07`)

- **TASK-07.1 (`frontend/src/utils/api.ts`)** : Exporter les instances centralisées des clients générés (`healthApi`, `botApi`, `pluginsApi`, `eventsApi`) à partir de `frontend/src/api`.
- **TASK-07.2 (`frontend/src/pages/paths.ts`, `frontend/src/components/constant.ts`, `frontend/src/pages/Pages.tsx`)** : Déclarer les routes `/` (Dashboard/Home), `/plugins` (Plugins), `/discord` (Discord/Providers) et `/events` (Events), mettre à jour `navItem` dans `constant.ts` et enregistrer les routes sous `Layout` dans `Pages.tsx`.
- **TASK-07.3 (`frontend/src/assets/locale/en/common.json` & `en/page.json`)** : Ajouter toutes les clés de traduction i18next pour la navigation (`header.home`, `header.plugins`, `header.discord`, `header.events`), le statut SSE (`sse.connected`, `sse.connecting`, `sse.disconnected`), les statuts de providers (Niveau 2) et de plugins (Niveau 3, dont `blocked`) et les sections des 4 pages.
- **TASK-07.4 (`frontend/src/components/header/index.tsx` & tests associés)** : Afficher l'indicateur d'état de connexion SSE (`connecting` / `connected` / `disconnected`) dans le `Header` et mettre à jour les tests Vitest du `Header`, `Layout` et `Pages`.

**Critères d'acceptation** :

- Aucune chaîne de texte codée en dur dans les composants (tout passe par `useTranslation`).
- Le Header affiche les 4 entrées de menu et l'état du flux SSE.

---

### US-08 : Provider SSE (`AuraStreamProvider`) pour Hooks React locaux

**En tant que** page React,  
**Je veux** consommer un contexte `useAuraStream()` qui maintient une unique connexion `EventSource` vers `/api/events`, déduplique les événements par ID et expose `status` et `lastEvent`,  
**Afin que** chaque hook de page puisse déclencher un refetch ciblé via `useEffect` lors d'une notification SSE.

#### Tasks (`US-08`)

- **TASK-08.1 (`frontend/src/utils/stream/index.tsx`)** : Implémenter `AuraStreamProvider` et le hook `useAuraStream()` (qui lève une erreur s'il est appelé hors du provider) : gestion de `EventSource`, écoute de `aura-event` / types d'événements de `aura-shared`, déduplication par `useRef` sur le dernier `id`, garde de démontage (`disposed`) pour éviter les fuites en `StrictMode`, et exposition de `{ status, lastEvent }`.
- **TASK-08.2 (`frontend/src/App.tsx`)** : Envelopper le contenu de `App` dans `AuraStreamProvider`.
- **TASK-08.3 (`frontend/src/utils/stream/index.test.tsx`)** : Tester avec un mock `EventSource` la connexion, la réception d'un événement valide, l'ignorance d'un JSON malformé ou d'un ID dupliqué, et la fermeture au démontage (couverture >= 85%).

---

### US-09 : Pages `Dashboard` et `Plugins` (Niveau 3) avec Hooks React locaux

**En tant qu'** administrateur AURA,  
**Je veux** visualiser les compteurs globaux sur le `Dashboard` (état des providers Niveau 2, plugins Niveau 3 actifs, commandes, événements/min) et administrer les plugins de haut niveau à chaud (liste, détail, `requiredProviders`, activer, désactiver, recharger) sur la page `Plugins` via des hooks locaux réagissant à `lastEvent`,  
**Afin de** piloter les plugins à chaud sans recharger la page.

#### Tasks (`US-09`)

- **TASK-09.1 (`frontend/src/pages/Home/hook.ts`, `style.ts`, `index.tsx`)** : Implémenter `useDashboardPage()` avec `useState` (`botStatus`, `providers`, `plugins`, `loading`, `error`), garde `active` dans `useEffect` pour éviter les réponses obsolètes, rechargement automatique quand `lastEvent?.type` est `provider.status`, `plugin.updated`, `plugin.error` ou `provider.event`, et affichage des 4 cartes KPI + liste des modules intermédiaires de Niveau 2.
- **TASK-09.2 (`frontend/src/pages/Plugins/hook.ts`, `style.ts`, `type.ts`, `index.tsx`)** : Implémenter `usePluginsPage()` : chargement de `pluginsApi`, affichage des providers requis par chaque plugin (`requiredProviders`) et de son statut (`active`, `disabled`, `blocked`, `error`), handlers d'actions à chaud (`handleEnable`, `handleDisable`, `handleReload`), et refetch automatique sur `lastEvent?.type === 'plugin.updated' | 'plugin.error' | 'provider.status'`.
- **TASK-09.3 (`frontend/src/pages/Home/index.test.tsx` & `frontend/src/pages/Plugins/index.test.tsx`)** : Tester les états `loading`, `error`, `empty`, l'affichage des données (dont statut `blocked`), les actions `enable`/`disable`/`reload` et le rafraîchissement sur événement SSE (couverture >= 85%).

---

### US-10 : Pages `Discord` (Module Niveau 2) et `Events` avec Hooks React locaux

**En tant qu'** administrateur AURA,  
**Je veux** inspecter sur la page `Discord` l'état des modules intermédiaires (Niveau 2) ainsi que la passerelle Discord, ses serveurs (guilds) et les commandes Slash enregistrées (ou voir clairement si le module Discord est débranché du Core), et suivre sur la page `Events` le flux d'événements temps réel en mémoire,  
**Afin de** superviser la couche intermédiaire et le cycle de vie des plugins en direct.

#### Tasks (`US-10`)

- **TASK-10.1 (`frontend/src/pages/Discord/hook.ts`, `style.ts`, `index.tsx`)** : Implémenter `useDiscordPage()` chargeant en parallèle (`Promise.all` avec garde `active`) la liste des providers de Niveau 2, le statut du module Discord, ses serveurs et les commandes enregistrées (avec gestion propre de l'état où le module Discord est désactivé/débranché), et rechargement sur `lastEvent?.type === 'provider.status' | 'provider.event' | 'plugin.updated'`.
- **TASK-10.2 (`frontend/src/pages/Events/hook.ts`, `style.ts`, `index.tsx`)** : Implémenter `useEventsPage()` chargeant l'historique mémoire initial via `eventsApi` puis empilant en mémoire les nouveaux `lastEvent` reçus du `useAuraStream()`, avec filtre par type d'événement (`provider.status`, `plugin.updated`, `plugin.error`, `provider.event`) et bouton de vidage local.
- **TASK-10.3 (`frontend/src/pages/Discord/index.test.tsx` & `frontend/src/pages/Events/index.test.tsx`)** : Tester le rendu avec module Discord actif, avec module Discord débranché, le filtrage des événements temps réel, les états d'erreur et la mise à jour SSE (couverture >= 85%).

---

## 3. Commandes de Validation par Agent

Chaque agent doit valider son US avant de la marquer terminée :

- **Shared** : `pnpm --filter aura-shared run build`
- **Génération API (après modification d'un contrôleur ou contrat)** : `pnpm run tsoa:gen`
- **Backend (Tests + Couverture >= 85%)** : `pnpm --filter aura-backend run test:ci`
- **Frontend (Tests + Lint + Build)** : `pnpm --filter aura run test && pnpm --filter aura run lint && pnpm --filter aura run build`

---

## 4. Pistes à étudier ultérieurement (Hors périmètre initial – Variante Plan B : TanStack Query)

*(Section conservée à titre d'étude pour une éventuelle évolution future vers un cache déclaratif `QueryClient` en mémoire invalidé par SSE)*

### Piste B.1 : Configuration `QueryClient` en mémoire et invalidation automatique par `AuraStreamProvider`

- **Dépendance à ajouter** : `pnpm --filter aura add @tanstack/react-query`.
- **`frontend/src/utils/queryClient.ts`** : Instance `createAuraQueryClient()` configurée uniquement en mémoire (aucune persistance `localStorage`) et clés centralisées `queryKeys` (`['bot', 'providers']`, `['bot', 'status']`, `['bot', 'guilds']`, `['bot', 'commands']`, `['plugins']`, `['plugins', id]`, `['events']`).
- **`AuraStreamProvider`** : Écoute `EventSource("/api/events")` et appelle automatiquement `queryClient.invalidateQueries()` :
  - `queryKeys.plugins` sur `plugin.updated`, `plugin.error` ou `provider.status`,
  - `queryKeys.bot` sur `provider.status` ou `provider.event`,
  - `queryKeys.events` sur tout événement SSE.

### Piste B.2 : Migration des hooks de pages (`Dashboard`, `Plugins`, `Discord`, `Events`) vers `useQuery` / `useMutation`

- **`useDashboardPage()`** : `useQuery` sur `queryKeys.botStatus`, `queryKeys.providers` et `queryKeys.plugins`.
- **`usePluginsPage()`** : `useQuery` (`queryKeys.plugins`) et `useMutation` pour `enablePlugin`, `disablePlugin` et `reloadPlugin` (avec invalidation de `queryKeys.plugins` dans `onSuccess`).
- **`useDiscordPage()` & `useEventsPage()`** : `useQuery` pour les providers de Niveau 2, le statut/serveurs/commandes du module Discord et l'historique des événements enrichi par `useAuraStream()`.
