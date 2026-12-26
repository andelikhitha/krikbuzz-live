
require("dotenv").config();

const mongoose = require("mongoose");

const Match = require("./models/Match");
const Ball = require("./models/Ball");
const Chat = require("./models/Chat");
const Prediction = require("./models/Prediction");

async function archiveDemo() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const oldMatch = await Match.findOne({ matchId: "demo" });

    if (!oldMatch) {
      throw new Error("Existing demo match was not found.");
    }

    const archiveId = "demo-archive-20261225";

    const archiveExists = await Match.findOne({ matchId: archiveId });

    if (archiveExists) {
      throw new Error("Archive already exists. No changes made.");
    }

    oldMatch.matchId = archiveId;
    await oldMatch.save();

    const balls = await Ball.updateMany(
      { matchId: "demo" },
      { $set: { matchId: archiveId } }
    );

    const chats = await Chat.updateMany(
      { matchId: "demo" },
      { $set: { matchId: archiveId } }
    );

    const predictions = await Prediction.updateMany(
      { matchId: "demo" },
      { $set: { matchId: archiveId } }
    );

    await Match.create({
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
      inningsScores: []
    });

    console.log("\nOld demo match archived successfully!");
    console.log("Archive ID:", archiveId);
    console.log("Archived balls:", balls.modifiedCount);
    console.log("Archived chats:", chats.modifiedCount);
    console.log("Archived predictions:", predictions.modifiedCount);
    console.log("Fresh demo match created: India vs Australia");
    console.log("New score: 0/0");

  } catch (error) {
    console.error("Archive failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

archiveDemo();
