import http from "node:http";
import express from "express";
import cors from "cors";
import { config } from "./config.js";
import { setupWebSocket } from "./websocket.js";

const app = express();

app.use(cors({ origin: config.clientOrigin }));
app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "careflow-server",
    demoMode: config.demoMode
  });
});

const server = http.createServer(app);
setupWebSocket(server);

server.listen(config.port, () => {
  console.log(`CareFlow server listening on http://localhost:${config.port}`);
  console.log(`WebSocket endpoint: ws://localhost:${config.port}/ws`);
});
