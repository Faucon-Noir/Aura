import express from "express";
import fs from "fs";
import path from "path";
import cors from "cors";
import dotenv from "dotenv";
import swaggerUi from "swagger-ui-express";
import { AuraEventType, getErrorMessage } from "aura-shared";
import { coreEvents } from "./events/coreEvents";
import { ProviderRegistry } from "./core/ProviderRegistry";
import { DiscordProviderModule } from "./providers/discord/DiscordProviderModule";
import { sseService } from "./services/SseService";

// Auto generated tsoa files
import { RegisterRoutes } from "./routes";
import swaggerDocument from "./swagger.json";

dotenv.config();
const PORT: number = parseInt(process.env.PORT || "0");
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

RegisterRoutes(app);

// Swagger UI
const customCss = fs.readFileSync(
  path.join(process.cwd(), "src/theme/swagger-dark.css"),
  "utf8",
);

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument, { customCss }),
);

try {
  if (swaggerDocument != null) console.info("✅ swagger file found !");
} catch (error: Error | any) {
  console.log("❌ No logs available", error.message);
}

const events = coreEvents;
const providers = new ProviderRegistry();
const discord = new DiscordProviderModule();

providers.registerProvider(discord, discord.metadata);
events.onAuraEvent((event) => {
  if (event.type !== AuraEventType.ProviderStatus || event.payload?.providerId !== discord.id) return;
  switch (event.payload.status) {
    case "connected":
      console.info("✅ Discord bot connected");
      break;
    case "connecting":
      console.info("👀 Discord bot connecting");
      break;
    case "disconnected":
      console.warn("⚠️ Discord bot disconnected");
      break;
    case "error":
      console.error("❌ Discord bot error");
      break;
  }
});

const startup = providers.startAllProviders(events).then(() => {
  if (providers.getProviderInfoList().find((provider) => provider.id === discord.id)?.status === "disabled") {
    console.info("Discord provider disabled");
  }
}).catch((error: unknown) => {
  console.error("❌ Discord bot startup failed:", getErrorMessage(error));
});

const server = app.listen(PORT, (): void => {
  return (
    console.log(`👀 Express is listening at ${process.env.CLIENT_URL}`),
    console.log(`👀 Swagger is listening at ${process.env.CLIENT_URL}/api-docs`)
  );
});

const shutdown = () => {
  sseService.closeAll();
  server.close();
  void startup.then(() => providers.stopAllProviders()).catch((error: unknown) => {
    console.error("Provider shutdown failed:", getErrorMessage(error));
  });
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
server.once("close", () => {
  sseService.closeAll();
  process.off("SIGINT", shutdown);
  process.off("SIGTERM", shutdown);
});

export { app };
export default server;
