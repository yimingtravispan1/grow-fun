import { buildApp } from "./app.js";
import { config } from "./config.js";
import { createWiring } from "./wiring.js";

const app = buildApp(createWiring(config));
await app.listen({ port: config.port, host: "0.0.0.0" });
