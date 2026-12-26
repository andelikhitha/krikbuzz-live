require("dotenv").config();

const mongoose = require("mongoose");
const Prediction = require("./models/Prediction");
const Ball = require("./models/Ball");
const User = require("./models/User");

async function cleanup() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const prediction = await Prediction.findOneAndDelete({
      matchId: "scoring-test"
    });

    if (prediction && prediction.pointsAwarded > 0) {
      await User.updateOne(
        { _id: prediction.userId },
        { $inc: { points: -prediction.pointsAwarded } }
      );
    }

    const result = await Ball.deleteMany({
      matchId: "scoring-test"
    });

    console.log("Temporary prediction removed.");
    console.log("Temporary deliveries removed:", result.deletedCount);
    console.log("Test points reversed:", prediction?.pointsAwarded || 0);

  } catch (error) {
    console.error("Cleanup failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

cleanup();