
const Match = require("../models/Match");
const Ball = require("../models/Ball");
const Prediction = require("../models/Prediction");

const { scoreCompletedOver } = require("./predictionService");
const { generateCommentary } = require("./commentaryService");

const INTERVAL = 8000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;
const SCORING_RETRIES = 3;

let timer = null;
let activeMatchId = null;
let isProcessing = false;

const teamLineups = {
  india: {
    batters: [
      "Rohit Sharma", "Shubman Gill", "Virat Kohli",
      "Suryakumar Yadav", "Hardik Pandya", "Rishabh Pant",
      "Ravindra Jadeja", "KL Rahul", "Shreyas Iyer",
      "Jasprit Bumrah", "Mohammed Siraj"
    ],
    bowlers: [
      "Jasprit Bumrah", "Mohammed Siraj",
      "Hardik Pandya", "Ravindra Jadeja", "Kuldeep Yadav"
    ]
  },
  australia: {
    batters: [
      "David Warner", "Travis Head", "Steve Smith",
      "Marnus Labuschagne", "Glenn Maxwell", "Mitchell Marsh",
      "Alex Carey", "Pat Cummins", "Mitchell Starc",
      "Josh Hazlewood", "Adam Zampa"
    ],
    bowlers: [
      "Pat Cummins", "Mitchell Starc",
      "Josh Hazlewood", "Adam Zampa", "Glenn Maxwell"
    ]
  },
  england: {
    batters: [
      "Jos Buttler", "Phil Salt", "Harry Brook",
      "Joe Root", "Ben Stokes", "Liam Livingstone",
      "Moeen Ali", "Sam Curran", "Chris Woakes",
      "Jofra Archer", "Mark Wood"
    ],
    bowlers: [
      "Jofra Archer", "Mark Wood",
      "Chris Woakes", "Sam Curran", "Moeen Ali"
    ]
  },
  pakistan: {
    batters: [
      "Babar Azam", "Mohammad Rizwan", "Fakhar Zaman",
      "Saim Ayub", "Iftikhar Ahmed", "Shadab Khan",
      "Imad Wasim", "Shaheen Afridi", "Naseem Shah",
      "Haris Rauf", "Mohammad Wasim"
    ],
    bowlers: [
      "Shaheen Afridi", "Naseem Shah",
      "Haris Rauf", "Shadab Khan", "Mohammad Wasim"
    ]
  },
  "new zealand": {
    batters: [
      "Kane Williamson", "Devon Conway", "Finn Allen",
      "Daryl Mitchell", "Glenn Phillips", "Mark Chapman",
      "Tom Latham", "Mitchell Santner", "Tim Southee",
      "Trent Boult", "Lockie Ferguson"
    ],
    bowlers: [
      "Tim Southee", "Trent Boult",
      "Lockie Ferguson", "Mitchell Santner", "Daryl Mitchell"
    ]
  },
  "south africa": {
    batters: [
      "Quinton de Kock", "Aiden Markram", "Reeza Hendricks",
      "Heinrich Klaasen", "David Miller", "Tristan Stubbs",
      "Marco Jansen", "Kagiso Rabada", "Anrich Nortje",
      "Keshav Maharaj", "Lungi Ngidi"
    ],
    bowlers: [
      "Kagiso Rabada", "Anrich Nortje",
      "Lungi Ngidi", "Marco Jansen", "Keshav Maharaj"
    ]
  }
};

const teamAliases = {
  ind: "india",
  aus: "australia",
  eng: "england",
  pak: "pakistan",
  nz: "new zealand",
  sa: "south africa"
};

function normalizeTeamName(name) {
  const normalized = String(name || "").trim().toLowerCase();
  return teamAliases[normalized] || normalized;
}

function getTeamPlayers(match, teamKey) {
  const team = match[teamKey];
  const teamName = team?.name || team?.shortName || "Unknown Team";
  const normalizedName = normalizeTeamName(teamName);

  if (teamLineups[normalizedName]) {
    return teamLineups[normalizedName];
  }

  const batters = Array.from(
    { length: 11 },
    (_, index) => `${teamName} Player ${index + 1}`
  );

  return {
    batters,
    bowlers: batters.slice(6)
  };
}

function getBattingLineup(match) {
  const teamKey = match.battingTeam === "team1" ? "team1" : "team2";
  return getTeamPlayers(match, teamKey).batters;
}

function getBowlingLineup(match) {
  const bowlingTeamKey =
    match.battingTeam === "team1" ? "team2" : "team1";

  return getTeamPlayers(match, bowlingTeamKey).bowlers;
}

function createPlayerState(match) {
  const lineup = getBattingLineup(match);

  if (lineup.length < 2) {
    throw new Error("The batting lineup must contain at least two players.");
  }

  return {
    innings: match.currentInnings,
    striker: lineup[0],
    nonStriker: lineup[1],
    nextBatterIndex: 2,
    dismissedPlayers: [],
    bowlerIndex: 0
  };
}

function getPlainPlayerState(match) {
  if (!match.playerState) return null;

  return typeof match.playerState.toObject === "function"
    ? match.playerState.toObject()
    : match.playerState;
}

function isPlayerStateValid(match) {
  const state = getPlainPlayerState(match);

  if (!state) return false;

  const lineup = getBattingLineup(match);
  const dismissedPlayers = state.dismissedPlayers || [];

  return (
    state.innings === match.currentInnings &&
    Boolean(state.striker) &&
    Boolean(state.nonStriker) &&
    state.striker !== state.nonStriker &&
    lineup.includes(state.striker) &&
    lineup.includes(state.nonStriker) &&
    !dismissedPlayers.includes(state.striker) &&
    !dismissedPlayers.includes(state.nonStriker) &&
    new Set(dismissedPlayers).size === dismissedPlayers.length &&
    Number.isInteger(state.nextBatterIndex) &&
    state.nextBatterIndex >= 2 &&
    state.nextBatterIndex <= lineup.length &&
    Number.isInteger(state.bowlerIndex) &&
    state.bowlerIndex >= 0
  );
}

function generateDelivery() {
  const value = Math.random();

  if (value < 0.04) {
    return {
      runs: 0,
      extras: 1,
      extraType: "wide",
      totalRuns: 1,
      wicket: false,
      wicketType: null,
      isLegal: false,
      commentary: "Wide ball! The batter leaves it alone."
    };
  }

  if (value < 0.07) {
    return {
      runs: 0,
      extras: 1,
      extraType: "no-ball",
      totalRuns: 1,
      wicket: false,
      wicketType: null,
      isLegal: false,
      commentary: "No ball! An extra run for the batting side."
    };
  }

  if (value < 0.12) {
    return {
      runs: 0,
      extras: 0,
      extraType: null,
      totalRuns: 0,
      wicket: true,
      wicketType: "bowled",
      isLegal: true,
      commentary: "OUT! The batter is bowled!"
    };
  }

  let runs;

  if (value < 0.37) runs = 0;
  else if (value < 0.65) runs = 1;
  else if (value < 0.76) runs = 2;
  else if (value < 0.79) runs = 3;
  else if (value < 0.94) runs = 4;
  else runs = 6;

  const messages = {
    0: "Dot ball! Good delivery.",
    1: "Quick single taken.",
    2: "Good running between the wickets. Two runs.",
    3: "Excellent running! Three runs.",
    4: "FOUR! Beautiful boundary!",
    6: "SIX! What a massive hit!"
  };

  return {
    runs,
    extras: 0,
    extraType: null,
    totalRuns: runs,
    wicket: false,
    wicketType: null,
    isLegal: true,
    commentary: messages[runs]
  };
}

function broadcastSafely(broadcast, message) {
  if (typeof broadcast !== "function") return;

  try {
    broadcast(message);
  } catch (error) {
    console.error("WebSocket broadcast error:", error.message);
  }
}

// Generate AI commentary without blocking the live broadcast.
async function updateAICommentary(savedBall, broadcast) {
  try {
    const commentary = await generateCommentary(savedBall);

    if (!commentary || typeof commentary !== "string") {
      return;
    }

    await Ball.findByIdAndUpdate(
      savedBall._id,
      { $set: { commentary } }
    );

    broadcastSafely(broadcast, {
      type: "commentary",
      matchId: savedBall.matchId,
      seq: savedBall.seq,
      commentary
    });

    console.log(`AI commentary updated for ball ${savedBall.seq}`);
  } catch (error) {
    console.error(
      `AI commentary failed for ball ${savedBall.seq}:`,
      error.message
    );
  }
}

// Calculate the next batting state before saving the delivery.
function updatePlayerState(match, delivery, dismissedBatter) {
  const currentState = getPlainPlayerState(match);

  if (!currentState) {
    throw new Error("Player state is missing.");
  }

  const state = {
    ...currentState,
    dismissedPlayers: [...(currentState.dismissedPlayers || [])]
  };

  const lineup = getBattingLineup(match);

  if (delivery.wicket) {
    const dismissed = dismissedBatter || state.striker;

    if (
      dismissed !== state.striker &&
      dismissed !== state.nonStriker
    ) {
      throw new Error("Dismissed batter is not at the crease.");
    }

    if (state.dismissedPlayers.includes(dismissed)) {
      throw new Error("Batter has already been dismissed.");
    }

    state.dismissedPlayers.push(dismissed);

    if (dismissed === state.striker) {
      state.striker = null;

      if (state.nextBatterIndex < lineup.length) {
        state.striker = lineup[state.nextBatterIndex];
        state.nextBatterIndex += 1;
      }
    } else {
      state.nonStriker = null;

      if (state.nextBatterIndex < lineup.length) {
        state.nonStriker = lineup[state.nextBatterIndex];
        state.nextBatterIndex += 1;
      }
    }
  } else if (delivery.runs % 2 === 1) {
    const previousStriker = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = previousStriker;
  }

  // Change ends after the sixth legal delivery.
  if (
    delivery.isLegal &&
    (match.legalBalls + 1) % 6 === 0
  ) {
    const previousStriker = state.striker;
    state.striker = state.nonStriker;
    state.nonStriker = previousStriker;

    state.bowlerIndex += 1;
  }

  return state;
}

function isInningsEnded(match) {
  return (
    match.wickets >= MAX_WICKETS ||
    match.legalBalls >= MAX_OVERS * 6 ||
    (
      match.currentInnings === 2 &&
      match.target != null &&
      match.runs >= match.target
    )
  );
}

// Check whether predictions for an innings are still awaiting scoring.
async function hasPendingScoring(matchId, innings) {
  return Boolean(
    await Prediction.exists({
      matchId,
      innings,
      scored: false
    })
  );
}

// Retry scoring for previously completed overs.
// This also recovers pending scoring after a backend restart.
async function retryPendingScoring(matchId, match) {
  try {
    const pendingOvers = await Prediction.aggregate([
      {
        $match: {
          matchId,
          scored: false
        }
      },
      {
        $group: {
          _id: {
            innings: "$innings",
            over: "$over"
          }
        }
      },
      {
        $sort: {
          "_id.innings": 1,
          "_id.over": 1
        }
      }
    ]);

    for (const item of pendingOvers) {
      const innings = item._id.innings;
      const over = item._id.over;

      const legalDeliveries = await Ball.countDocuments({
        matchId,
        innings,
        over,
        isLegal: true
      });

      const inningsAlreadyEnded =
        match.currentInnings > innings ||
        match.status === "completed" ||
        (
          match.currentInnings === innings &&
          isInningsEnded(match)
        );

      const overCompleted =
        legalDeliveries >= 6 || inningsAlreadyEnded;

      if (!overCompleted) {
        continue;
      }

      try {
        await scoreCompletedOver(matchId, innings, over);
      } catch (error) {
        console.error(
          `Pending scoring retry failed for innings ${innings}, over ${over}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error(
      "Unable to check pending prediction scoring:",
      error.message
    );
  }
}

// Attempt scoring more than once for temporary database failures.
async function scoreOverWithRetry(matchId, innings, over) {
  for (let attempt = 1; attempt <= SCORING_RETRIES; attempt += 1) {
    try {
      return await scoreCompletedOver(matchId, innings, over);
    } catch (error) {
      console.error(
        `Scoring attempt ${attempt}/${SCORING_RETRIES} failed for ` +
        `innings ${innings}, over ${over}: ${error.message}`
      );

      if (attempt < SCORING_RETRIES) {
        await new Promise(resolve =>
          setTimeout(resolve, attempt * 500)
        );
      }
    }
  }

  console.error(
    `Scoring remains pending for innings ${innings}, over ${over}. ` +
    "It will be retried."
  );

  return null;
}

async function handleInningsEnd(match, updatedMatch, matchId) {
  const inningsSnapshot = {
    innings: match.currentInnings,
    battingTeam: match.battingTeam,
    runs: updatedMatch.runs,
    wickets: updatedMatch.wickets,
    legalBalls: updatedMatch.legalBalls
  };

  const inningsScores = [
    ...(updatedMatch.inningsScores || []).filter(
      item => item.innings !== match.currentInnings
    ),
    inningsSnapshot
  ];

  if (match.currentInnings === 1) {
    const nextBattingTeam =
      match.battingTeam === "team1" ? "team2" : "team1";

    const nextMatchState = {
      ...match.toObject(),
      battingTeam: nextBattingTeam,
      currentInnings: 2
    };

    const transition = await Match.findOneAndUpdate(
      {
        matchId,
        currentInnings: 1,
        status: "live"
      },
      {
        $set: {
          inningsScores,
          currentInnings: 2,
          battingTeam: nextBattingTeam,
          runs: 0,
          wickets: 0,
          legalBalls: 0,
          target: updatedMatch.runs + 1,
          playerState: createPlayerState(nextMatchState)
        }
      },
      {
        returnDocument: "after"
      }
    );

    if (!transition) {
      throw new Error("Unable to transition to the second innings.");
    }

    console.log(
      `First innings completed: ${updatedMatch.runs}/${updatedMatch.wickets}`
    );
    console.log(`Second innings target: ${updatedMatch.runs + 1}`);

    return;
  }

  const firstInnings = inningsScores.find(
    item => item.innings === 1
  );

  if (!firstInnings) {
    throw new Error("First innings score is missing.");
  }

  const target = match.target;

  let winner;
  let result;

  if (updatedMatch.runs >= target) {
    winner = match.battingTeam;

    const winningTeam =
      winner === "team1" ? match.team1.name : match.team2.name;

    result = `${winningTeam} won by ${
      MAX_WICKETS - updatedMatch.wickets
    } wickets`;
  } else if (updatedMatch.runs === firstInnings.runs) {
    winner = "tie";
    result = "Match tied";
  } else {
    winner = match.battingTeam === "team1" ? "team2" : "team1";

    const winningTeam =
      winner === "team1" ? match.team1.name : match.team2.name;

    result = `${winningTeam} won by ${
      firstInnings.runs - updatedMatch.runs
    } runs`;
  }

  const completion = await Match.findOneAndUpdate(
    {
      matchId,
      currentInnings: 2,
      status: "live"
    },
    {
      $set: {
        inningsScores,
        status: "completed",
        winner,
        result
      }
    }
  );

  if (!completion) {
    throw new Error("Unable to complete the match.");
  }

  console.log("MATCH COMPLETED!");
  console.log(result);

  if (activeMatchId === matchId) {
    stopLiveSimulator();
  }
}

async function simulateBall(broadcast, matchId) {
  if (!matchId) {
    throw new Error("Match ID is required.");
  }

  if (isProcessing) {
    throw new Error("A delivery is already being processed.");
  }

  isProcessing = true;

  try {
    const match = await Match.findOne({
      matchId,
      status: "live"
    });

    if (!match) {
      throw new Error("Match is not currently live.");
    }

    // Retry scoring for any previously completed overs.
    await retryPendingScoring(matchId, match);

    // Recover an innings transition only after all predictions
    // for that innings have been successfully scored.
    if (isInningsEnded(match)) {
      const pendingScoring = await hasPendingScoring(
        matchId,
        match.currentInnings
      );

      if (pendingScoring) {
        console.log(
          `Innings ${match.currentInnings} is waiting for prediction scoring.`
        );

        return {
          type: "scoring-pending",
          matchId,
          innings: match.currentInnings
        };
      }

      await handleInningsEnd(match, match, matchId);

      return {
        type: "innings-recovery",
        matchId,
        innings: match.currentInnings
      };
    }

    // Initialize player state only for a genuinely new innings.
    if (!match.playerState) {
      if (match.legalBalls !== 0 || match.wickets !== 0) {
        throw new Error(
          "Player state is missing from an innings that has already started."
        );
      }

      match.playerState = createPlayerState(match);
      await match.save();
    }

    if (!isPlayerStateValid(match)) {
      throw new Error(
        "Invalid player state. Delivery was not generated."
      );
    }

    const latestBall = await Ball.findOne({
      matchId
    }).sort({ seq: -1 });

    const seq = latestBall ? latestBall.seq + 1 : 1;

    const delivery = generateDelivery();

    const over = Math.floor(match.legalBalls / 6);
    const ballNumber = (match.legalBalls % 6) + 1;

    const state = getPlainPlayerState(match);
    const batsman = state.striker;

    const bowlingLineup = getBowlingLineup(match);
    const bowler =
      bowlingLineup[state.bowlerIndex % bowlingLineup.length];

    if (!batsman || !bowler) {
      throw new Error("A batter or bowler is unavailable.");
    }

    const dismissedBatter = delivery.wicket ? batsman : null;

    // Validate and calculate player state before creating the ball.
    const updatedPlayerState = updatePlayerState(
      match,
      delivery,
      dismissedBatter
    );

    const ballData = {
      matchId,
      seq,
      innings: match.currentInnings,
      over,
      ball: ballNumber,
      batsman,
      bowler,
      ...delivery,
      dismissedBatter,
      createdAt: new Date()
    };

    const savedBall = await Ball.create(ballData);

    let updatedMatch;

    try {
      // Update the score only if the match is still at the expected state.
      updatedMatch = await Match.findOneAndUpdate(
        {
          matchId,
          status: "live",
          currentInnings: match.currentInnings,
          legalBalls: match.legalBalls,
          wickets: match.wickets,
          runs: match.runs
        },
        {
          $inc: {
            runs: delivery.totalRuns,
            wickets: delivery.wicket ? 1 : 0,
            legalBalls: delivery.isLegal ? 1 : 0
          },
          $set: {
            playerState: updatedPlayerState
          }
        },
        {
          returnDocument: "after"
        }
      );

      if (!updatedMatch) {
        throw new Error(
          "Match changed before the delivery could be saved."
        );
      }
    } catch (error) {
      // Remove the ball if its matching score update failed.
      await Ball.deleteOne({
        _id: savedBall._id
      });

      throw error;
    }

    const message = {
      type: "ball",
      ...savedBall.toObject(),
      score: {
        runs: updatedMatch.runs,
        wickets: updatedMatch.wickets,
        legalBalls: updatedMatch.legalBalls,
        innings: updatedMatch.currentInnings,
        target: updatedMatch.target
      }
    };

    // Broadcast the stored delivery immediately.
    broadcastSafely(broadcast, message);

    // AI commentary is asynchronous and never blocks the ball broadcast.
    void updateAICommentary(savedBall, broadcast);

    console.log(
      `Match ${matchId} | Innings ${match.currentInnings} | ` +
      `${savedBall.batsman} | ${updatedMatch.runs}/${updatedMatch.wickets}`
    );

    const overCompleted =
      delivery.isLegal &&
      updatedMatch.legalBalls > 0 &&
      updatedMatch.legalBalls % 6 === 0;

    const inningsEnded = isInningsEnded(updatedMatch);

    // Score a completed over, or the final partial over at innings end.
    if (overCompleted || inningsEnded) {
      await scoreOverWithRetry(
        matchId,
        match.currentInnings,
        over
      );
    }

    if (inningsEnded) {
      // Never transition or complete the match while predictions
      // for the current innings are still waiting to be scored.
      const pendingScoring = await hasPendingScoring(
        matchId,
        match.currentInnings
      );

      if (pendingScoring) {
        console.log(
          `Innings ${match.currentInnings} ended. ` +
          "Waiting for pending prediction scoring before transition."
        );
      } else {
        await handleInningsEnd(match, updatedMatch, matchId);
      }
    }

    return message;

  } catch (error) {
    console.error("Ball simulation error:", error.message);
    throw error;

  } finally {
    isProcessing = false;
  }
}

function startLiveSimulator(matchId, broadcast) {
  if (!matchId) {
    throw new Error("Match ID is required to start simulator.");
  }

  if (timer && activeMatchId === matchId) {
    console.log("Simulator is already running for this match.");
    return;
  }

  if (timer) {
    stopLiveSimulator();
  }

  activeMatchId = matchId;

  console.log("Live cricket simulator started.");
  console.log(`Active match: ${matchId}`);
  console.log(`Delivery interval: ${INTERVAL / 1000} seconds`);
  console.log("Player rotation and AI commentary enabled.");
  console.log("Prediction scoring retry enabled.");

  timer = setInterval(async () => {
    if (isProcessing) return;

    try {
      await simulateBall(broadcast, matchId);
    } catch (error) {
      if (
        activeMatchId === matchId &&
        error.message === "Match is not currently live."
      ) {
        stopLiveSimulator();
      } else {
        console.error(
          "Automatic simulation error:",
          error.message
        );
      }
    }
  }, INTERVAL);
}

function stopLiveSimulator() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }

  activeMatchId = null;

  console.log("Live cricket simulator stopped.");
}

module.exports = {
  startLiveSimulator,
  stopLiveSimulator,
  simulateBall
};
