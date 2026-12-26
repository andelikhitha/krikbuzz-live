const mongoose = require("mongoose");

const inningsSchema = new mongoose.Schema(
  {
    innings: {
      type: Number,
      required: true
    },
    battingTeam: {
      type: String,
      enum: ["team1", "team2"],
      required: true
    },
    runs: {
      type: Number,
      default: 0
    },
    wickets: {
      type: Number,
      default: 0
    },
    legalBalls: {
      type: Number,
      default: 0
    }
  },
  { _id: false }
);

const playerStateSchema = new mongoose.Schema(
  {
    innings: {
      type: Number,
      default: 1
    },
    striker: {
      type: String,
      default: null
    },
    nonStriker: {
      type: String,
      default: null
    },
    nextBatterIndex: {
      type: Number,
      default: 2
    },
    dismissedPlayers: {
      type: [String],
      default: []
    },
    bowlerIndex: {
      type: Number,
      default: 0
    }
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      default: "demo"
    },

    team1: {
      name: { type: String, required: true },
      shortName: { type: String, required: true }
    },

    team2: {
      name: { type: String, required: true },
      shortName: { type: String, required: true }
    },

    venue: {
      type: String,
      default: "Demo Cricket Stadium"
    },

    format: {
      type: String,
      default: "T20"
    },

    status: {
      type: String,
      enum: ["upcoming", "live", "completed"],
      default: "upcoming"
    },

    currentInnings: {
      type: Number,
      default: 1
    },

    battingTeam: {
      type: String,
      enum: ["team1", "team2"],
      default: "team1"
    },

    runs: {
      type: Number,
      default: 0
    },

    wickets: {
      type: Number,
      default: 0
    },

    legalBalls: {
      type: Number,
      default: 0
    },

    target: {
      type: Number,
      default: null
    },

    inningsScores: {
      type: [inningsSchema],
      default: []
    },

    playerState: {
      type: playerStateSchema,
      default: null
    },

    winner: {
      type: String,
      default: null
    },

    result: {
      type: String,
      default: null
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("Match", matchSchema);