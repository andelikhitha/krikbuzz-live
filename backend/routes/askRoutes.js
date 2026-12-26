const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { askMatchQuestion } = require("../services/askMatchService");

const router = express.Router();

const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many questions. Please try again later."
  }
});

// Ask AI about a live match
router.post("/:id/ask", askLimiter, async (req, res) => {
  try {
    const { question } = req.body;

    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.trim().length > 500
    ) {
      return res.status(400).json({
        message: "Question must contain between 1 and 500 characters."
      });
    }

    const answer = await askMatchQuestion(
      req.params.id,
      question.trim()
    );

    return res.status(200).json({ answer });

  } catch (error) {
    console.error("Ask Match error:", error.message);

    if (error.message === "Match not found.") {
      return res.status(404).json({
        message: "Match not found."
      });
    }

    if (error.message === "Please enter a valid question.") {
      return res.status(400).json({
        message: error.message
      });
    }

    return res.status(503).json({
      message: "AI assistant is temporarily unavailable. Please try again."
    });
  }
});

module.exports = router;