
const express = require("express");
const crypto = require("crypto");

const Match = require("../models/Match");
const Ball = require("../models/Ball");

const authMiddleware = require("../middleware/authMiddleware");
const adminMiddleware = require("../middleware/adminMiddleware");

const router = express.Router();

// Calculate scorecard for one innings
function calculateInningsScorecard(balls, inningsNumber, battingTeamName) {
  const inningsBalls = balls
    .filter(ball => ball.innings === inningsNumber)
    .sort((a, b) => a.seq - b.seq);

  const battingStats = {};
  const bowlingStats = {};

  let totalRuns = 0;
  let totalWickets = 0;
  let legalBalls = 0;
  let totalExtras = 0;

  const extrasBreakdown = {
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    penalty: 0,
    total: 0
  };

  const fallOfWickets = [];
  const overFigures = {};

  function getBattingStats(name) {
    if (!battingStats[name]) {
      battingStats[name] = {
        player: name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: "not out",
        strikeRate: 0
      };
    }

    return battingStats[name];
  }

  function getBowlingStats(name) {
    if (!bowlingStats[name]) {
      bowlingStats[name] = {
        player: name,
        balls: 0,
        runs: 0,
        wickets: 0,
        maidens: 0,
        overs: "0.0",
        economy: 0
      };
    }

    return bowlingStats[name];
  }

  inningsBalls.forEach(ball => {
    const batterName = ball.batsman || "Unknown Batter";
    const bowlerName = ball.bowler || "Unknown Bowler";

    const batterStats = getBattingStats(batterName);
    const bowlerStats = getBowlingStats(bowlerName);

    const runs = Number(ball.runs || 0);
    const deliveryExtras = Number(ball.extras || 0);
    const deliveryRuns = Number(
      ball.totalRuns ?? runs + deliveryExtras
    );

    const commentary = String(ball.commentary || "").toLowerCase();

    // Use structured extraType for new deliveries.
    // Retain a fallback for older records.
    const extraType = ball.extraType ||
      (commentary.startsWith("wide")
        ? "wide"
        : commentary.startsWith("no ball")
          ? "no-ball"
          : null);

    totalRuns += deliveryRuns;
    totalExtras += deliveryExtras;

    extrasBreakdown.total += deliveryExtras;

    if (extraType === "wide") {
      extrasBreakdown.wides += deliveryExtras;
    } else if (extraType === "no-ball") {
      extrasBreakdown.noBalls += deliveryExtras;
    } else if (extraType === "bye") {
      extrasBreakdown.byes += deliveryExtras;
    } else if (extraType === "leg-bye") {
      extrasBreakdown.legByes += deliveryExtras;
    } else if (extraType === "penalty") {
      extrasBreakdown.penalty += deliveryExtras;
    }

    // A wide does not count as a ball faced.
    if (extraType !== "wide") {
      batterStats.balls += 1;
    }

    // Only legal deliveries count towards overs.
    if (ball.isLegal) {
      legalBalls += 1;
      bowlerStats.balls += 1;
    }

    // Runs credited to the batter.
    batterStats.runs += runs;

    if (!extraType && runs === 4) {
      batterStats.fours += 1;
    }

    if (!extraType && runs === 6) {
      batterStats.sixes += 1;
    }

    // Byes, leg-byes and penalty runs are not charged to the bowler.
    const bowlerConceded =
      deliveryRuns -
      (
        ["bye", "leg-bye", "penalty"].includes(extraType)
          ? deliveryExtras
          : 0
      );

    bowlerStats.runs += bowlerConceded;

    // Track individual bowler over figures for maiden calculations.
    const overKey = `${bowlerName}:${ball.over}`;

    if (!overFigures[overKey]) {
      overFigures[overKey] = {
        bowler: bowlerName,
        over: ball.over,
        runs: 0,
        legalBalls: 0
      };
    }

    overFigures[overKey].runs += bowlerConceded;

    if (ball.isLegal) {
      overFigures[overKey].legalBalls += 1;
    }

    // Wicket calculation.
    if (ball.wicket) {
      totalWickets += 1;

      const dismissedBatter =
        ball.dismissedBatter || batterName;

      const dismissedStats = getBattingStats(dismissedBatter);

      dismissedStats.out = true;
      dismissedStats.dismissal = ball.wicketType || "out";

      const dismissalType = String(
        ball.wicketType || ""
      )
        .toLowerCase()
        .replace(/-/g, " ")
        .trim();

      const nonBowlerDismissals = [
        "run out",
        "retired hurt",
        "retired out",
        "obstructing the field",
        "timed out"
      ];

      if (!nonBowlerDismissals.includes(dismissalType)) {
        bowlerStats.wickets += 1;
      }

      fallOfWickets.push({
        wicket: totalWickets,
        score: totalRuns,
        player: dismissedBatter,
        over: `${ball.over}.${ball.ball}`
      });
    }
  });

  // Calculate maiden overs.
  Object.values(overFigures).forEach(figure => {
    if (figure.legalBalls === 6 && figure.runs === 0) {
      const bowler = bowlingStats[figure.bowler];

      if (bowler) {
        bowler.maidens += 1;
      }
    }
  });

  // Batting figures.
  const batting = Object.values(battingStats).map(player => ({
    ...player,
    strikeRate: player.balls
      ? Number(
          ((player.runs / player.balls) * 100).toFixed(2)
        )
      : 0
  }));

  // Bowling figures.
  const bowling = Object.values(bowlingStats).map(player => ({
    ...player,
    overs: `${Math.floor(player.balls / 6)}.${player.balls % 6}`,
    economy: player.balls
      ? Number(
          (player.runs / (player.balls / 6)).toFixed(2)
        )
      : 0
  }));

  return {
    innings: inningsNumber,
    battingTeam: battingTeamName,
    runs: totalRuns,
    wickets: totalWickets,
    legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls
      ? Number(
          (totalRuns / (legalBalls / 6)).toFixed(2)
        )
      : 0,
    extras: totalExtras,
    extrasBreakdown,
    batting,
    bowling,
    fallOfWickets
  };
}

// Get all matches, newest first
router.get("/", async (req, res) => {
  try {
    const matches = await Match.find().sort({ createdAt: -1 });

    res.status(200).json(matches);
  } catch (error) {
    console.error("Get matches error:", error.message);

    res.status(500).json({
      message: "Unable to fetch matches."
    });
  }
});

// Create a new match (Admin only)
router.post("/", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { team1, team2, venue } = req.body;

    if (
      !team1?.name?.trim() ||
      !team1?.shortName?.trim() ||
      !team2?.name?.trim() ||
      !team2?.shortName?.trim() ||
      !venue?.trim()
    ) {
      return res.status(400).json({
        message: "Enter both team names, short names and the venue."
      });
    }

    if (
      team1.name.trim().toLowerCase() ===
      team2.name.trim().toLowerCase()
    ) {
      return res.status(400).json({
        message: "Both teams must be different."
      });
    }

    const existingLiveMatch = await Match.findOne({
      status: "live"
    });

    if (existingLiveMatch) {
      return res.status(409).json({
        message: `A match is already live: ${existingLiveMatch.team1.name} vs ${existingLiveMatch.team2.name}. Complete it before creating another match.`
      });
    }

    const matchId = `match-${crypto.randomUUID()}`;

    const match = await Match.create({
      matchId,

      team1: {
        name: team1.name.trim(),
        shortName: team1.shortName.trim().toUpperCase()
      },

      team2: {
        name: team2.name.trim(),
        shortName: team2.shortName.trim().toUpperCase()
      },

      venue: venue.trim(),
      format: "T20",
      status: "live",

      currentInnings: 1,
      battingTeam: "team1",

      runs: 0,
      wickets: 0,
      legalBalls: 0,
      target: null,

      inningsScores: [],

      // The simulator initializes players using the selected teams.
      playerState: null
    });

    if (
      typeof req.app.locals.startLiveSimulator !== "function"
    ) {
      await Match.deleteOne({ matchId });

      return res.status(500).json({
        message: "Match simulator is unavailable."
      });
    }

    req.app.locals.startLiveSimulator(matchId);

    console.log(
      `New match created: ${match.team1.name} vs ${match.team2.name}`
    );

    res.status(201).json({
      message: "New match created successfully.",
      match
    });

  } catch (error) {
    console.error("Create match error:", error.message);

    res.status(500).json({
      message: "Unable to create match."
    });
  }
});

// Get ball history with sequence-based recovery
router.get("/:id/balls", async (req, res) => {
  try {
    const since =
      req.query.since === undefined
        ? 0
        : Number(req.query.since);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        message: "since must be a non-negative integer."
      });
    }

    const match = await Match.findOne({
      matchId: req.params.id
    });

    if (!match) {
      return res.status(404).json({
        message: "Match not found."
      });
    }

    const balls = await Ball.find({
      matchId: req.params.id,
      seq: { $gt: since }
    })
      .sort({ seq: 1 })
      .lean();

    res.status(200).json({ balls });

  } catch (error) {
    console.error("Get balls error:", error.message);

    res.status(500).json({
      message: "Unable to fetch ball history."
    });
  }
});

// Get full batting and bowling scorecard
router.get("/:id/scorecard", async (req, res) => {
  try {
    const match = await Match.findOne({
      matchId: req.params.id
    }).lean();

    if (!match) {
      return res.status(404).json({
        message: "Match not found."
      });
    }

    const balls = await Ball.find({
      matchId: req.params.id
    })
      .sort({ seq: 1 })
      .lean();

    // This app starts innings 1 with team1 batting.
    // Innings 2 is therefore team2 batting.
    const scorecards = [
      calculateInningsScorecard(
        balls,
        1,
        match.team1.name
      ),
      calculateInningsScorecard(
        balls,
        2,
        match.team2.name
      )
    ];

    res.status(200).json({
      matchId: match.matchId,
      team1: match.team1,
      team2: match.team2,
      status: match.status,
      result: match.result,
      scorecards
    });

  } catch (error) {
    console.error("Scorecard error:", error.message);

    res.status(500).json({
      message: "Unable to generate scorecard."
    });
  }
});

// Get a single match
router.get("/:id", async (req, res) => {
  try {
    const match = await Match.findOne({
      matchId: req.params.id
    });

    if (!match) {
      return res.status(404).json({
        message: "Match not found."
      });
    }

    res.status(200).json(match);

  } catch (error) {
    console.error("Get match error:", error.message);

    res.status(500).json({
      message: "Unable to fetch match."
    });
  }
});

module.exports = router;
