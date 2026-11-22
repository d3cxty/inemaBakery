import { createServer } from "node:http";
import { createApp } from "./app.js";
import { getConfig } from "./config.js";

const config = getConfig();
const app = createApp(config.WEB_ORIGIN);
const server = createServer(app);
server.listen(config.PORT, () => {
  console.log(`API listening on ${config.PORT}`);
});

let shuttingDown = false;
async function shutdown(signal: "SIGTERM" | "SIGINT") {
  if (shuttingDown) return;
  shuttingDown = true;

  server.close(async (error) => {
    if (error) {
      console.error(`Failed to shut down API on ${signal}`, error);
      process.exitCode = 1;
    }

    try {
      await app.locals.databaseClient?.end({ timeout: 5 });
    } catch (closeError) {
      console.error("Failed to close database pool", closeError);
      process.exitCode = 1;
    }

    if (!process.exitCode) process.exit(0);
  });
}

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
