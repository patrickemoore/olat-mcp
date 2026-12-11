/** Entry point of the main Vercel Function (bundled by scripts/vercel-build.ts). */
import { vercelHandler } from "./app.ts";

export default vercelHandler(process.env);
