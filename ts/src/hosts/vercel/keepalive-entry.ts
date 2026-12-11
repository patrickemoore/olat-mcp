/** Entry point of the private keep-alive function that the Vercel schedule runs. */
import { keepAliveHandler } from "./app.ts";

export default keepAliveHandler(process.env);
