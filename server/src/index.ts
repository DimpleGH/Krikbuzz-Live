
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { createServer, Server } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import authRouter from "./auth";

dotenv.config();

const app = express();
const server: Server = createServer(app);

app.use(cors({
  origin: ["http://localhost:5173", "http://localhost:5174"]
}));
app.use(express.json());
app.use("/api/auth", authRouter);

const teams = {
  India: [
    "Rohit Sharma", "Shubman Gill", "Virat Kohli",
    "Shreyas Iyer", "KL Rahul", "Hardik Pandya",
    "Ravindra Jadeja", "Axar Patel", "Kuldeep Yadav",
    "Jasprit Bumrah", "Mohammed Siraj"
  ],
  Australia: [
    "Travis Head", "David Warner", "Steve Smith",
    "Marnus Labuschagne", "Glenn Maxwell", "Mitchell Marsh",
    "Alex Carey", "Pat Cummins", "Mitchell Starc",
    "Adam Zampa", "Josh Hazlewood"
  ]
};

const bowlers = {
  India: ["Jasprit Bumrah", "Mohammed Siraj", "Hardik Pandya", "Kuldeep Yadav", "Ravindra Jadeja"],
  Australia: ["Pat Cummins", "Mitchell Starc", "Josh Hazlewood", "Adam Zampa", "Glenn Maxwell"]
};

type Batter = {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  out: boolean;
};

type Bowler = {
  name: string;
  balls: number;
  runs: number;
  wickets: number;
};

type Ball = {
  type: "ball";
  seq: number;
  matchId: string;
  innings: number;
  over: string;
  runs: number;
  extras: number;
  extraType: string | null;
  wicket: boolean;
  total: number;
  wickets: number;
  overs: string;
  commentary: string;
};

type InningsSummary = {
  innings: number;
  team: string;
  runs: number;
  wickets: number;
  overs: string;
};

function createBatters(team: "India" | "Australia"): Batter[] {
  return teams[team].map(name => ({
    name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false
  }));
}

function createBowlers(team: "India" | "Australia"): Bowler[] {
  return bowlers[team].map(name => ({
    name,
    balls: 0,
    runs: 0,
    wickets: 0
  }));
}

const match = {
  id: "demo",
  name: "India vs Australia",
  status: "LIVE",
  runs: 0,
  wickets: 0,
  legalBalls: 0,
  innings: 1,
  seq: 0,
  balls: [] as Ball[],
  inningsHistory: [] as InningsSummary[],
  batters: createBatters("India"),
  bowlers: createBowlers("Australia"),
  striker: 0,
  nonStriker: 1,
  nextBatter: 2,
  result: ""
};

const clients = new Set<WebSocket>();

function getOvers() {
  return `${Math.floor(match.legalBalls / 6)}.${match.legalBalls % 6}`;
}

function getBowlerOvers(bowler: Bowler) {
  return `${Math.floor(bowler.balls / 6)}.${bowler.balls % 6}`;
}

function getBattingTeam() {
  return match.innings === 1 ? "India" : "Australia";
}

function getBowlingTeam() {
  return match.innings === 1 ? "Australia" : "India";
}

function getMatch() {
  return {
    id: match.id,
    name: match.name,
    status: match.status,
    score: `${match.runs}/${match.wickets}`,
    overs: getOvers(),
    innings: match.innings,
    battingTeam: getBattingTeam(),
    bowlingTeam: getBowlingTeam(),
    result: match.result
  };
}

function getScorecard() {
  const firstInnings = match.inningsHistory[0];
  const target = match.innings === 2 && firstInnings
    ? firstInnings.runs + 1
    : null;

  const runsRequired = target === null
    ? null
    : Math.max(0, target - match.runs);

  const ballsRemaining = Math.max(0, 120 - match.legalBalls);

  return {
    innings: match.innings,
    battingTeam: getBattingTeam(),
    bowlingTeam: getBowlingTeam(),
    status: match.status,
    target,
    runsRequired,
    ballsRemaining,
    oversRemaining: `${Math.floor(ballsRemaining / 6)}.${ballsRemaining % 6}`,
    requiredRunRate: runsRequired !== null && ballsRemaining > 0
      ? (runsRequired / (ballsRemaining / 6)).toFixed(2)
      : null,
    inningsHistory: match.inningsHistory,
    result: match.result,

    batting: match.batters
      .filter((b, i) => b.balls > 0 || b.runs > 0 || b.out || i < match.nextBatter)
      .map(b => ({
        ...b,
        strikeRate: b.balls
          ? ((b.runs / b.balls) * 100).toFixed(2)
          : "0.00",
        status: b.out ? "Out" : "Not Out"
      })),

    bowling: match.bowlers
      .filter(b => b.balls > 0 || b.runs > 0)
      .map(b => ({
        ...b,
        overs: getBowlerOvers(b),
        economy: b.balls
          ? (b.runs / (b.balls / 6)).toFixed(2)
          : "0.00"
      })),

    striker: match.batters[match.striker]?.name || "—",
    nonStriker: match.batters[match.nonStriker]?.name || "—",
    currentBowler: match.bowlers[
      Math.floor(match.legalBalls / 6) % match.bowlers.length
    ]?.name || "—"
  };
}

function broadcast(ball: Ball) {
  const message = JSON.stringify({
    ...ball,
    scorecard: getScorecard(),
    match: getMatch()
  });

  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

function finishInnings() {
  const team = getBattingTeam();

  match.inningsHistory.push({
    innings: match.innings,
    team,
    runs: match.runs,
    wickets: match.wickets,
    overs: getOvers()
  });

  console.log(
    `${team} innings completed: ${match.runs}/${match.wickets}`
  );

  if (match.innings === 1) {
    match.innings = 2;
    match.runs = 0;
    match.wickets = 0;
    match.legalBalls = 0;
    match.batters = createBatters("Australia");
    match.bowlers = createBowlers("India");
    match.striker = 0;
    match.nonStriker = 1;
    match.nextBatter = 2;

    console.log(
      `Australia needs ${match.inningsHistory[0].runs + 1} runs to win.`
    );
  } else {
    const first = match.inningsHistory[0];
    const second = match.runs;

    if (second > first.runs) {
      const wicketsLeft = 10 - match.wickets;
      match.result = `Australia won by ${wicketsLeft} wickets`;
    } else if (second < first.runs) {
      match.result = `India won by ${first.runs - second} runs`;
    } else {
      match.result = "Match tied";
    }

    match.status = "COMPLETED";

    match.inningsHistory.push({
      innings: 2,
      team: "Australia",
      runs: match.runs,
      wickets: match.wickets,
      overs: getOvers()
    });

    console.log(match.result);
  }
}

function generateBall() {
  if (match.status === "COMPLETED") return;

  if (match.wickets >= 10 || match.legalBalls >= 120) {
    finishInnings();

    if (match.status === "COMPLETED") return;
  }

  let runs = 0;
  let extras = 0;
  let extraType: string | null = null;
  let wicket = false;
  let commentary = "";

  const random = Math.random();

  if (random < 0.04) {
    extras = 1;
    extraType = "wide";
    commentary = "Wide ball! One extra run.";
  } else if (random < 0.07) {
    extras = 1;
    extraType = "no-ball";
    commentary = "No ball! One extra run.";
  } else if (random < 0.11) {
    wicket = true;
    commentary = "OUT! A wicket falls!";
  } else if (random < 0.42) {
    commentary = "Dot ball! No run scored.";
  } else if (random < 0.72) {
    runs = 1;
    commentary = "Good running! One run.";
  } else if (random < 0.84) {
    runs = 2;
    commentary = "Two runs taken.";
  } else if (random < 0.89) {
    runs = 3;
    commentary = "Three runs!";
  } else if (random < 0.96) {
    runs = 4;
    commentary = "FOUR! Beautiful boundary!";
  } else {
    runs = 6;
    commentary = "SIX! What a shot!";
  }

  const overNumber = Math.floor(match.legalBalls / 6);
  const ballNumber = (match.legalBalls % 6) + 1;

  const batter = match.batters[match.striker];
  const bowler = match.bowlers[
    Math.floor(match.legalBalls / 6) % match.bowlers.length
  ];

  if (extraType !== "wide") {
    batter.balls++;
  }

  batter.runs += runs;

  if (runs === 4) batter.fours++;
  if (runs === 6) batter.sixes++;

  bowler.runs += runs + extras;

  if (extraType !== "wide" && extraType !== "no-ball") {
    bowler.balls++;
  }

  if (wicket) {
    batter.out = true;
    bowler.wickets++;
    match.wickets++;

    if (match.nextBatter < match.batters.length) {
      match.striker = match.nextBatter;
      match.nextBatter++;
    }

    commentary = `${batter.name} is OUT! ${commentary}`;
  }

  match.runs += runs + extras;

  if (extraType !== "wide" && extraType !== "no-ball") {
    match.legalBalls++;
  }

  if (runs % 2 === 1 && !wicket) {
    [match.striker, match.nonStriker] = [
      match.nonStriker,
      match.striker
    ];
  }

  if (match.legalBalls > 0 && match.legalBalls % 6 === 0) {
    [match.striker, match.nonStriker] = [
      match.nonStriker,
      match.striker
    ];
  }

  match.seq++;

  const ball: Ball = {
    type: "ball",
    seq: match.seq,
    matchId: match.id,
    innings: match.innings,
    over: `${overNumber}.${ballNumber}`,
    runs,
    extras,
    extraType,
    wicket,
    total: match.runs,
    wickets: match.wickets,
    overs: getOvers(),
    commentary
  };

  match.balls.push(ball);
  broadcast(ball);

  console.log(
    `Innings ${match.innings} | ${getBattingTeam()} | ${match.runs}/${match.wickets} | ${getOvers()}`
  );
}

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/matches", (_req, res) => {
  res.json([getMatch()]);
});

app.get("/api/matches/:id/balls", (req, res) => {
  if (req.params.id !== "demo") {
    res.status(404).json({ error: "Match not found" });
    return;
  }

  const since = Math.max(
    0,
    Number.parseInt(String(req.query.since ?? "0"), 10) || 0
  );

  res.json({
    balls: match.balls.filter(ball => ball.seq > since)
  });
});

app.get("/api/matches/:id/scorecard", (req, res) => {
  if (req.params.id !== "demo") {
    res.status(404).json({ error: "Match not found" });
    return;
  }

  res.json({
    match: getMatch(),
    ...getScorecard()
  });
});

const wss = new WebSocketServer({
  server,
  path: "/ws"
});

wss.on("connection", (socket, request) => {
  const url = new URL(request.url || "/ws", "http://localhost");
  const matchId = url.searchParams.get("matchId") || "demo";
  const since = Math.max(
    0,
    Number.parseInt(url.searchParams.get("since") || "0", 10) || 0
  );

  if (matchId !== "demo") {
    socket.close(1008, "Match not found");
    return;
  }

  clients.add(socket);

  socket.send(JSON.stringify({
    type: "connected",
    matchId: "demo",
    message: "Connected to Krikbuzz Live"
  }));

  match.balls
    .filter(ball => ball.seq > since)
    .forEach(ball => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({
          ...ball,
          scorecard: getScorecard(),
          match: getMatch()
        }));
      }
    });

  socket.on("close", () => clients.delete(socket));
  socket.on("error", () => clients.delete(socket));
});

const PORT = Number(process.env.PORT) || 5000;

(server as any).listen(PORT, () => {
  console.log(`Krikbuzz server running at http://localhost:${PORT}`);
});