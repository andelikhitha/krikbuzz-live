
const express = require("express");

const Prediction = require("../models/Prediction");
const Match = require("../models/Match");
const Ball = require("../models/Ball");

const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

const MAX_OVERS = 20;

async function isOverStarted(matchId, innings, over) {
  return Boolean(
    await Ball.exists({
      matchId,
      innings,
      over
    })
  );
}

// Submit a prediction
router.post("/:id/predictions", authMiddleware, async (req, res) => {
  try {
    const { innings, over, bucket } = req.body;
    const matchId = req.params.id;

    // Validate input.
    if (
      !Number.isInteger(innings) ||
      innings < 1 ||
      !Number.isInteger(over) ||
      over < 0 ||
      over >= MAX_OVERS ||
      !["0-5", "6-10", "11+"].includes(bucket)
    ) {
      return res.status(400).json({
        message: "Invalid prediction details"
      });
    }

    // Check whether the match exists.
    const match = await Match.findOne({ matchId });

    if (!match) {
      return res.status(404).json({
        message: "Match not found"
      });
    }

    if (match.status !== "live") {
      return res.status(400).json({
        message: "Predictions are available only during a live match"
      });
    }

    if (innings !== match.currentInnings) {
      return res.status(400).json({
        message: "Predictions are allowed only for the current innings"
      });
    }

    // Predictions are accepted only between overs.
    // Six legal deliveries complete an over.
    const legalBalls = match.legalBalls || 0;

    if (legalBalls % 6 !== 0) {
      return res.status(400).json({
        message: "Predictions are locked until the current over is completed"
      });
    }

    // Calculate the next over from legal deliveries.
    const nextOver = Math.floor(legalBalls / 6);

    if (nextOver >= MAX_OVERS) {
      return res.status(400).json({
        message: "No more prediction overs are available in this innings"
      });
    }

    if (over !== nextOver) {
      return res.status(400).json({
        message: `Predictions are allowed only for over ${nextOver + 1}`
      });
    }

    // Check whether any delivery has already started this over.
    const overStarted = await isOverStarted(
      matchId,
      innings,
      over
    );

    if (overStarted) {
      return res.status(400).json({
        message: "Predictions are locked because this over has started"
      });
    }

    // Create the prediction.
    const prediction = await Prediction.create({
      matchId,
      userId: req.user.id,
      innings,
      over,
      bucket
    });

    // Recheck after creation to protect against a delivery
    // starting between the initial check and the insert.
    const [latestMatch, latestOverStarted] = await Promise.all([
      Match.findOne({ matchId }).select(
        "status currentInnings legalBalls"
      ),

      isOverStarted(matchId, innings, over)
    ]);

    const predictionStillValid =
      latestMatch &&
      latestMatch.status === "live" &&
      latestMatch.currentInnings === innings &&
      latestMatch.legalBalls === legalBalls &&
      !latestOverStarted;

    if (!predictionStillValid) {
      await Prediction.deleteOne({
        _id: prediction._id,
        userId: req.user.id,
        scored: false
      });

      return res.status(400).json({
        message: "The over started while submitting your prediction. Please try the next available over."
      });
    }

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already predicted for this over"
      });
    }

    console.error("Prediction error:", error.message);

    return res.status(500).json({
      message: "Unable to submit prediction"
    });
  }
});

// Get match leaderboard
router.get("/:id/leaderboard", async (req, res) => {
  try {
    const matchId = req.params.id;

    const leaderboard = await Prediction.aggregate([
      {
        $match: { matchId }
      },
      {
        $group: {
          _id: "$userId",
          totalPoints: {
            $sum: "$pointsAwarded"
          },
          predictionsCount: {
            $sum: 1
          },
          correctPredictions: {
            $sum: {
              $cond: [
                { $gt: ["$pointsAwarded", 0] },
                1,
                0
              ]
            }
          }
        }
      },
      {
        $sort: {
          totalPoints: -1,
          correctPredictions: -1
        }
      },
      {
        $limit: 50
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "_id",
          as: "user"
        }
      },
      {
        $unwind: "$user"
      },
      {
        $project: {
          _id: 0,
          userId: "$_id",
          name: "$user.name",
          totalPoints: 1,
          predictionsCount: 1,
          correctPredictions: 1
        }
      }
    ]);

    return res.status(200).json({
      matchId,
      leaderboard
    });

  } catch (error) {
    console.error("Leaderboard error:", error.message);

    return res.status(500).json({
      message: "Unable to fetch leaderboard"
    });
  }
});

module.exports = router;
