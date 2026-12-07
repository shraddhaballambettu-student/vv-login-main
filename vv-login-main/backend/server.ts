// ------------------------------------------------------------
// VV Login - server.ts
// This is the starting point of our application.
// It does 4 things:
//   1. Connects to MongoDB Atlas (our cloud database)
//   2. Serves the web pages in the "public" folder
//   3. Turns our browser TypeScript (client/*.ts) into JavaScript
//   4. Handles signup, login, logout, and account deletion requests
// ------------------------------------------------------------

// NOTE: Bun automatically reads the .env file, so values like
// process.env.MONGODB_URI are ready to use. No extra package needed!

import express from "express";
import mongoose from "mongoose";
import path from "path";
import { createServer } from "node:http";
import { Server as SocketIOServer } from "socket.io";

import authRoutes from "./routes/auth";
import ecosystemRoutes, { registerRealtimeMessaging } from "./routes/ecosystem";
import profileFileRoutes from "./routes/profileFiles";
import opportunitiesAdminRoutes from "./routes/opportunitiesAdmin";
import opportunityNotificationRoutes from "./routes/opportunityNotifications";
import careerRoadmapRoutes from "./routes/careerRoadmap";
import studentProgressRoutes from "./routes/studentProgress";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// ---------- Middleware ----------
// Lets Express read JSON data sent from the browser (req.body)
app.use(express.json());
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// ---------- API routes ----------
// Every route inside routes/auth.ts will start with /api
app.use("/api", authRoutes);
app.use("/api", profileFileRoutes);
app.use("/api", ecosystemRoutes);
app.use("/api", opportunitiesAdminRoutes);
app.use("/api", opportunityNotificationRoutes);
app.use("/api", careerRoadmapRoutes);
app.use("/api", studentProgressRoutes);

// ---------- Frontend ----------
// In production, serve the built React application.
const frontendDir = path.join(import.meta.dir, "..", "frontend", "dist");
app.use(express.static(frontendDir));
app.use((req, res, next) => {
  if (req.method === "GET" && req.accepts("html")) {
    res.sendFile(path.join(frontendDir, "index.html"));
    return;
  }
  next();
});

// ---------- Connect to MongoDB, then start the server ----------
const mongoUri = process.env.MONGODB_URI;

if (!mongoUri) {
  console.error("❌ MONGODB_URI is missing. Did you create the .env file? (see README Step 5)");
  process.exit(1);
}

try {
  await mongoose.connect(mongoUri);
  console.log("✅ Connected to MongoDB Atlas");
  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: false },
  });
  registerRealtimeMessaging(io);
  httpServer.listen(PORT, () => {
    console.log(`🚀 VV Login is running at http://bshraddha.duckdns.org:${PORT}`);
  });
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  console.error("❌ Could not connect to MongoDB:", message);
  process.exit(1);
}
