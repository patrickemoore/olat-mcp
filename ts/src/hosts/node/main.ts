/** Entry point of the container: serve on $PORT, as Cloud Run expects. */
import { createNodeServer } from "./server.ts";
import { settingsFromEnv } from "./settings.ts";

const settings = settingsFromEnv(process.env);
const server = await createNodeServer(settings);
server.listen(settings.port, "0.0.0.0");
