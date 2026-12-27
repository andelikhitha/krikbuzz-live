
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoose = require("mongoose");
const http = require("http");
const { WebSocketServer, WebSocket } = require("ws");

require("dotenv").config();

const Match = require("./models/Match");
const Ball = require("./models/Ball");
const Prediction = require("./models/Prediction");

const authRoutes = require("./routes/authRoutes");
const matchRoutes = require("./routes/matchRoutes");
const predictionRoutes = require("./routes/predictionRoutes");
const chatRoutes = require("./routes/chatRoutes");
const askRoutes = require("./routes/askRoutes");

const authMiddleware = require("./middleware/authMiddleware");
const adminMiddleware = require("./middleware/adminMiddleware");

const {
  startLiveSimulator,
  stopLiveSimulator,
  simulateBall
} = require("./services/liveMatchService");

const app = express();
const server = http.createServer(app);

app.use(helmet());

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173"
}));

app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    database: mongoose.connection.readyState === 1
      ? "connected"
      : "disconnected"
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);
app.use("/api/matches", predictionRoutes);
app.use("/api/matches", chatRoutes);
app.use("/api/matches", askRoutes);

const wss = new WebSocketServer({ noServer: true });

// Broadcast ball and commentary updates.
function broadcastBall(message) {
  wss.clients.forEach((client) => {
    if (
      client.readyState === WebSocket.OPEN &&
      client.matchId === message.matchId
    ) {
      if (client.isReplaying) {
        client.pendingMessages.push(message);
      } else {
        client.send(JSON.stringify(message));
      }
    }
  });
}

// Broadcast live chat messages.
function broadcastChat(message) {
  const payload = {
    type: "chat",
    chat: message
  };

  wss.clients.forEach((client) => {
    if (
      client.readyState === WebSocket.OPEN &&
      client.matchId === message.matchId &&
      !client.isReplaying
    ) {
      client.send(JSON.stringify(payload));
    }
  });
}

app.locals.broadcastBall = broadcastBall;
app.locals.broadcastChat = broadcastChat;

app.locals.startLiveSimulator = (matchId) => {
  startLiveSimulator(matchId, broadcastBall);
};

app.locals.stopLiveSimulator = stopLiveSimulator;

// Admin manual delivery simulation.
app.post(
  "/api/matches/:id/simulate",
  authMiddleware,
  adminMiddleware,
  async (req, res) => {
    try {
      const match = await Match.findOne({
        matchId: req.params.id
      });

      if (!match) {
        return res.status(404).json({
          message: "Match not found."
        });
      }

      if (match.status !== "live") {
        return res.status(400).json({
          message: "Match is not currently live."
        });
      }

      const result = await simulateBall(
        broadcastBall,
        req.params.id
      );

      return res.status(200).json({
        message: "Delivery simulated successfully.",
        result
      });

    } catch (error) {
      console.error("Admin simulation error:", error.message);

      return res.status(500).json({
        message: error.message || "Unable to simulate delivery."
      });
    }
  }
);

// WebSocket upgrade and match-specific connection.
server.on("upgrade", async (request, socket, head) => {
  try {
    const url = new URL(
      request.url,
      `http://${request.headers.host}`
    );

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get("matchId");
    const since = Number(url.searchParams.get("since") || 0);

    if (
      !matchId ||
      !Number.isSafeInteger(since) ||
      since < 0
    ) {
      socket.destroy();
      return;
    }

    const match = await Match.findOne({ matchId });

    if (!match) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.matchId = matchId;
      ws.isReplaying = true;
      ws.pendingMessages = [];

      wss.emit("connection", ws, request, since);
    });

  } catch (error) {
    console.error("WebSocket upgrade error:", error.message);
    socket.destroy();
  }
});

// Replay missed deliveries after a connection or reconnection.
wss.on("connection", async (ws, request, since) => {
  try {
    const balls = await Ball.find({
      matchId: ws.matchId,
      seq: { $gt: since }
    })
      .sort({ seq: 1 })
      .lean();

    let lastSentSeq = since;

    for (const ball of balls) {
      if (ws.readyState !== WebSocket.OPEN) return;

      ws.send(JSON.stringify({
        type: "ball",
        ...ball
      }));

      lastSentSeq = Math.max(lastSentSeq, ball.seq);
    }

    ws.pendingMessages.sort((a, b) => a.seq - b.seq);

    for (const message of ws.pendingMessages) {
      if (ws.readyState !== WebSocket.OPEN) return;

      if (message.seq > lastSentSeq) {
        ws.send(JSON.stringify(message));
        lastSentSeq = message.seq;
      }
    }

    ws.pendingMessages = [];
    ws.isReplaying = false;

    console.log(
      `WebSocket connected: ${ws.matchId}, replayed ${balls.length} balls`
    );

  } catch (error) {
    console.error("Ball replay error:", error.message);
    ws.close(1011, "Unable to replay balls");
  }
});

// Create or prepare the assessment demo match.
// Completed demo matches are archived before a fresh match is started.
async function prepareDemoMatch() {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      let demoMatch = await Match.findOne({
        matchId: "demo"
      }).session(session);

      // First deployment: create the demo match.
      if (!demoMatch) {
        await Match.create([{
          matchId: "demo",
          team1: {
            name: "India",
            shortName: "IND"
          },
          team2: {
            name: "Australia",
            shortName: "AUS"
          },
          venue: "Narendra Modi Stadium, Ahmedabad",
          format: "T20",
          status: "live",
          currentInnings: 1,
          battingTeam: "team1",
          runs: 0,
          wickets: 0,
          legalBalls: 0,
          target: null,
          inningsScores: [],
          playerState: null,
          winner: null,
          result: null
        }], { session });

        console.log("New India vs Australia demo match created.");
        return;
      }

      // Preserve completed match history before restarting the demo.
      if (demoMatch.status === "completed") {
        const archiveId = `demo-archive-${Date.now()}`;

        const archiveData = demoMatch.toObject();

        delete archiveData._id;
        delete archiveData.__v;

        archiveData.matchId = archiveId;

        await Match.create([archiveData], { session });

        // Move old deliveries to the archived match ID.
        await Ball.updateMany(
          { matchId: "demo" },
          { $set: { matchId: archiveId } },
          { session }
        );

        // Move old predictions without deleting their history.
        await Prediction.updateMany(
          { matchId: "demo" },
          { $set: { matchId: archiveId } },
          { session }
        );

        console.log(
          `Previous demo match archived as ${archiveId}.`
        );

        // Prepare a fresh demo match.
        demoMatch.status = "live";
        demoMatch.currentInnings = 1;
        demoMatch.battingTeam = "team1";
        demoMatch.runs = 0;
        demoMatch.wickets = 0;
        demoMatch.legalBalls = 0;
        demoMatch.target = null;
        demoMatch.inningsScores = [];
        demoMatch.playerState = null;
        demoMatch.winner = null;
        demoMatch.result = null;

        await demoMatch.save({ session });

        console.log("Completed demo match restarted.");
        return;
      }

      // Make an existing upcoming demo match live.
      if (demoMatch.status === "upcoming") {
        demoMatch.status = "live";
        await demoMatch.save({ session });

        console.log("Upcoming demo match changed to LIVE.");
      }

      // An already-live demo match keeps its current score.
      console.log("Existing live demo match preserved.");
    });

  } finally {
    await session.endSession();
  }
}

// Server startup.
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB Atlas connected successfully!");

    // Always ensure the assessment demo is available.
    await prepareDemoMatch();

    const activeMatch = await Match.findOne({
      matchId: "demo",
      status: "live"
    });

    if (!activeMatch) {
      throw new Error("Unable to prepare the live demo match.");
    }

    server.listen(PORT, () => {
      console.log(
        `Krikbuzz backend running on http://localhost:${PORT}`
      );

      console.log(
        `WebSocket endpoint: ws://localhost:${PORT}/ws`
      );

      console.log("Real-time chat broadcasting enabled!");
      console.log("Ask Match AI endpoint enabled!");
      console.log("Admin simulation endpoint enabled!");

      console.log(
        `Starting automatic demo match: ${activeMatch.matchId}`
      );

      // Start the simulator without requiring admin action.
      startLiveSimulator(
        activeMatch.matchId,
        broadcastBall
      );
    });

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();
