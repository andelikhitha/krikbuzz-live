
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const Chat = require("../models/Chat");
const Match = require("../models/Match");
const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");
const { moderateMessage } = require("../services/geminiService");

const router = express.Router();

const chatLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user.id,
  message: {
    message: "Too many messages. Please wait before sending again."
  }
});

// Send a chat message with AI moderation and local fallback.
router.post("/:id/chat", authMiddleware, chatLimiter, async (req, res) => {
  try {
    const matchId = req.params.id;
    const { text } = req.body;

    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.trim().length > 500
    ) {
      return res.status(400).json({
        message: "Message must contain between 1 and 500 characters"
      });
    }

    const match = await Match.findOne({ matchId });

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const cleanedMessage = text.trim();

    const isBlocked = await moderateMessage(cleanedMessage);

    if (isBlocked) {
      return res.status(422).json({
        message: "Your message was blocked by AI moderation"
      });
    }

    const user = await User.findById(req.user.id).select("name");

    const chatMessage = await Chat.create({
      matchId,
      userId: req.user.id,
      userName: user?.name || "Fan",
      text: cleanedMessage
    });

    if (typeof req.app.locals.broadcastChat === "function") {
      try {
        req.app.locals.broadcastChat(chatMessage.toObject());
      } catch (broadcastError) {
        console.error(
          "Chat broadcast error:",
          broadcastError.message
        );
      }
    }

    return res.status(201).json({
      message: "Chat message sent successfully",
      chat: chatMessage
    });
  } catch (error) {
    console.error("Chat error:", error.message);

    return res.status(500).json({
      message: "Unable to send chat message. Please try again."
    });
  }
});

// Get recent chat messages.
router.get("/:id/chat", async (req, res) => {
  try {
    const matchId = req.params.id;

    const match = await Match.findOne({ matchId });

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    const messages = await Chat.find({
      matchId,
      isBlocked: false
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      messages: messages.reverse()
    });
  } catch (error) {
    console.error("Chat retrieval error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch chat messages"
    });
  }
});

module.exports = router;
