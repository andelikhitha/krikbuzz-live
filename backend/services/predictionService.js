
const mongoose = require("mongoose");

const Prediction = require("../models/Prediction");
const Ball = require("../models/Ball");
const User = require("../models/User");

function getBucket(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

function calculatePoints(predicted, actual) {
  const buckets = ["0-5", "6-10", "11+"];

  if (predicted === actual) return 10;

  const predictedIndex = buckets.indexOf(predicted);
  const actualIndex = buckets.indexOf(actual);

  if (
    predictedIndex !== -1 &&
    actualIndex !== -1 &&
    Math.abs(predictedIndex - actualIndex) === 1
  ) {
    return 3;
  }

  return 0;
}

async function scoreCompletedOver(matchId, innings, over) {
  const session = await mongoose.startSession();

  let scoringResult = {
    totalRuns: 0,
    actualBucket: null,
    predictionsScored: 0,
    pointsAwarded: 0
  };

  try {
    await session.withTransaction(
      async () => {
        // Calculate total runs from every delivery in this over.
        const result = await Ball.aggregate([
          {
            $match: {
              matchId,
              innings,
              over
            }
          },
          {
            $group: {
              _id: null,
              totalRuns: {
                $sum: "$totalRuns"
              }
            }
          }
        ]).session(session);

        const totalRuns = result.length
          ? result[0].totalRuns
          : 0;

        const actualBucket = getBucket(totalRuns);

        // Find predictions that are still waiting for scoring.
        const predictions = await Prediction.find({
          matchId,
          innings,
          over,
          scored: false
        }).session(session);

        let predictionsScored = 0;
        let pointsAwarded = 0;

        for (const prediction of predictions) {
          const points = calculatePoints(
            prediction.bucket,
            actualBucket
          );

          // Claim the prediction only if it is still unscored.
          const update = await Prediction.updateOne(
            {
              _id: prediction._id,
              scored: false
            },
            {
              $set: {
                actualBucket,
                pointsAwarded: points,
                scored: true
              }
            },
            {
              session
            }
          );

          // Another scoring attempt may already have claimed it.
          if (update.modifiedCount !== 1) {
            continue;
          }

          // Award points inside the same transaction.
          if (points > 0) {
            const userUpdate = await User.updateOne(
              {
                _id: prediction.userId
              },
              {
                $inc: {
                  points
                }
              },
              {
                session
              }
            );

            // Abort the transaction if the user does not exist.
            if (userUpdate.matchedCount !== 1) {
              throw new Error(
                `User not found while awarding prediction points: ${prediction.userId}`
              );
            }

            pointsAwarded += points;
          }

          predictionsScored += 1;
        }

        scoringResult = {
          totalRuns,
          actualBucket,
          predictionsScored,
          pointsAwarded
        };
      },
      {
        readPreference: "primary",
        readConcern: {
          level: "snapshot"
        },
        writeConcern: {
          w: "majority"
        }
      }
    );

    console.log(
      `Over ${over} scored: ${scoringResult.totalRuns} runs | ` +
      `Bucket: ${scoringResult.actualBucket} | ` +
      `Predictions: ${scoringResult.predictionsScored} | ` +
      `Points awarded: ${scoringResult.pointsAwarded}`
    );

    return scoringResult;

  } catch (error) {
    console.error(
      "Prediction scoring transaction failed:",
      error.message
    );

    // Let the caller know scoring failed.
    // Uncommitted changes are rolled back.
    throw error;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  scoreCompletedOver,
  getBucket,
  calculatePoints
};
