import { createApp } from "./app.js";
import { APP_CONFIG, type AppConfig } from "./config.js";

const app = await createApp();
const { port } = app.get<AppConfig>(APP_CONFIG);
await app.listen(port, "0.0.0.0");
console.log(`Mini DPP API: http://localhost:${port}`);
