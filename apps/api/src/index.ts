import { createServer } from "node:http";
import { createApp } from "./app.js";
import { getConfig } from "./config.js";

const config = getConfig();
const server = createServer(createApp(config.WEB_ORIGIN));
server.listen(config.PORT, () => {
  console.log(`API listening on ${config.PORT}`);
});

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error("Failed to shut down API", error);
      process.exitCode = 1;
    }
  });
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
