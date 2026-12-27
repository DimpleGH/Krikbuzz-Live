import React, { useEffect, useMemo, useState } from "react";
import {
  Activity, Radio, RefreshCw, Trophy, CircleDot,
  Wifi, WifiOff, Target, LogOut, Lock, Mail, User
} from "lucide-react";
import "./App.css";

const API = "http://localhost:5000";

type Ball = {
  type?: string;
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

type Match = {
  id: string;
  name: string;
  status: string;
  score: string;
  overs: string;
};

type Batter = {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: string;
  status: string;
};

type Bowler = {
  name: string;
  balls: number;
  runs: number;
  wickets: number;
  overs: string;
  economy: string;
};

type Scorecard = {
  innings: number;
  batting: Batter[];
  bowling: Bowler[];
  striker: string;
  nonStriker: string;
  currentBowler: string;
};

function Dashboard({ user, onLogout }: {
  user: { id: string; name: string; email: string };
  onLogout: () => void;
}) {
  const [match, setMatch] = useState<Match | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [online, setOnline] = useState(false);
  const [tab, setTab] = useState("commentary");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let socket: WebSocket | null = null;

    async function start() {
      try {
        const [healthRes, matchRes, ballsRes, scorecardRes] =
          await Promise.all([
            fetch(`${API}/api/health`),
            fetch(`${API}/api/matches`),
            fetch(`${API}/api/matches/demo/balls?since=0`),
            fetch(`${API}/api/matches/demo/scorecard`)
          ]);

        if (
          !healthRes.ok ||
          !matchRes.ok ||
          !ballsRes.ok ||
          !scorecardRes.ok
        ) {
          throw new Error("Could not load match data");
        }

        const health = await healthRes.json();
        const matches = await matchRes.json();
        const history = await ballsRes.json();
        const scorecardData = await scorecardRes.json();

        if (!active) return;

        setOnline(health.status === "ok");
        setMatch(matches[0] || null);
        setBalls(history.balls || []);
        setScorecard(scorecardData);

        const lastSeq = history.balls?.length
          ? Math.max(...history.balls.map((b: Ball) => b.seq))
          : 0;

        socket = new WebSocket(
          `ws://localhost:5000/ws?matchId=demo&since=${lastSeq}`
        );

        socket.onopen = () => {
          if (active) setOnline(true);
        };

        socket.onmessage = (event) => {
          if (!active) return;

          try {
            const data = JSON.parse(event.data);

            if (data.type === "ball" || data.matchId === "demo") {
              const ball = data as Ball;

              setBalls(previous => {
                if (previous.some(b => b.seq === ball.seq)) return previous;
                return [...previous, ball].slice(-200);
              });

              setMatch(previous => previous ? {
                ...previous,
                score: `${ball.total}/${ball.wickets}`,
                overs: ball.overs
              } : previous);

              if (data.scorecard) {
                setScorecard(data.scorecard);
              }
            }
          } catch (error) {
            console.error("Ball update error:", error);
          }
        };

        socket.onclose = () => {
          if (active) setOnline(false);
        };

        socket.onerror = () => {
          if (active) setOnline(false);
        };
      } catch (error) {
        console.error("Match loading error:", error);
        if (active) setOnline(false);
      } finally {
        if (active) setLoading(false);
      }
    }

    start();

    return () => {
      active = false;
      socket?.close();
    };
  }, []);

  const score = match?.score || "0/0";
  const [runs, wickets] = score.split("/").map(Number);
  const overs = match?.overs || "0.0";
  const [overNumber, ballNumber] = overs.split(".").map(Number);
  const legalBalls = overNumber * 6 + ballNumber;

  const runRate = legalBalls > 0
    ? (runs / (legalBalls / 6)).toFixed(2)
    : "0.00";

  const recentBalls = useMemo(
    () => balls.slice(-12).reverse(),
    [balls]
  );

  const currentOverBalls = useMemo(() => {
    const legal = balls.filter(
      b => b.extraType !== "wide" && b.extraType !== "no-ball"
    );

    const lastOver = Math.floor(legal.length / 6);

    return balls.filter(b => {
      const legalBefore = balls.filter(
        x => x.seq < b.seq &&
          x.extraType !== "wide" &&
          x.extraType !== "no-ball"
      ).length;

      return Math.floor(legalBefore / 6) === lastOver;
    }).slice(-8);
  }, [balls]);

  const overRuns = currentOverBalls.reduce(
    (sum, ball) => sum + ball.runs + ball.extras,
    0
  );

  const getBallLabel = (ball: Ball) => {
    if (ball.wicket) return "W";
    if (ball.extraType === "wide") return "Wd";
    if (ball.extraType === "no-ball") return "Nb";
    return String(ball.runs);
  };

  const getBallClass = (ball: Ball) => {
    if (ball.wicket) return "wicket";
    if (ball.runs === 6) return "six";
    if (ball.runs === 4) return "four";
    if (ball.extraType) return "extra";
    return ball.runs === 0 ? "dot" : "normal";
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <Activity size={35} />
        <h2>Loading Krikbuzz Live...</h2>
        <p>Connecting to the match server</p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <a href="#" className="logo">
          <Activity size={27} />
          KRIK<span>BUZZ</span><small>LIVE</small>
        </a>

        <nav>
          <a href="#match">Matches</a>
          <a href="#scorecard">Scorecard</a>
          <a href="#commentary">Commentary</a>
        </nav>

        <div className={`connection ${online ? "connected" : "disconnected"}`}>
          {online ? <Wifi size={15} /> : <WifiOff size={15} />}
          {online ? "LIVE CONNECTED" : "RECONNECTING"}
        </div>
      </header>

      <main className="main-content">
        <div className="breadcrumb">
          Home <span>/</span> Cricket <span>/</span> Live Match Centre
        </div>

        <section className="match-heading" id="match">
          <div>
            <span className="live-pill"><i /> LIVE MATCH</span>
            <h1>{match?.name || "India vs Australia"}</h1>
            <p>International Cricket • Demo Match Centre</p>
          </div>

          <div className="match-status">
            <Trophy size={18} />
            <span>{scorecard?.innings || 1}st Innings</span>
          </div>
        </section>

        <section className="score-card">
          <div className="score-card-top">
            <span>INDIA</span>
            <span className="live-text"><i /> LIVE SCORE</span>
          </div>

          <div className="score-main">
            <div className="team-name">
              <div className="team-flag">IND</div>
              <div><h2>India</h2><p>Batting</p></div>
            </div>

            <div className="main-score">
              <strong>{score}</strong>
              <span>{overs} Overs</span>
            </div>
          </div>

          <div className="score-details">
            <div><span>Run Rate</span><strong>{runRate}</strong></div>
            <div><span>Wickets</span><strong>{wickets}/10</strong></div>
            <div><span>Runs</span><strong>{runs}</strong></div>
            <div><span>Legal Balls</span><strong>{legalBalls}</strong></div>
          </div>

          <div className="score-footer">
            <span><Radio size={15} /> Live updates every delivery</span>
            <span><RefreshCw size={14} /> Auto updating</span>
          </div>
        </section>

        <section className="match-grid">
          <div className="panel commentary-panel" id="commentary">
            <div className="panel-heading">
              <div><Radio size={19} /><h2>Ball-by-Ball Commentary</h2></div>
              <span className="live-pill"><i /> LIVE</span>
            </div>

            <div className="over-summary">
              <div>
                <span>CURRENT OVER</span>
                <h3>{overNumber}.{ballNumber}</h3>
              </div>
              <div className="over-total">
                <span>RUNS IN CURRENT OVER</span>
                <strong>{overRuns}</strong>
              </div>
            </div>

            <div className="over-balls">
              {currentOverBalls.map(ball => (
                <div key={ball.seq} className={`ball-chip ${getBallClass(ball)}`}>
                  {getBallLabel(ball)}
                </div>
              ))}
            </div>

            <div className="section-divider">
              <span>DELIVERY UPDATES</span>
              <span>{balls.length} recorded</span>
            </div>

            <div className="commentary-list">
              {recentBalls.length === 0 ? (
                <p className="empty">Waiting for the first delivery...</p>
              ) : recentBalls.map(ball => (
                <div className="commentary-item" key={ball.seq}>
                  <div className={`commentary-result ${getBallClass(ball)}`}>
                    {getBallLabel(ball)}
                  </div>
                  <div className="commentary-description">
                    <strong>Over {ball.over}</strong>
                    <p>{ball.commentary}</p>
                    <small>Score: {ball.total}/{ball.wickets}</small>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="side-column">
            <div className="panel">
              <div className="panel-heading">
                <div><Activity size={19} /><h2>Match Summary</h2></div>
              </div>
              <div className="summary-row"><span>Current Score</span><strong>{score}</strong></div>
              <div className="summary-row"><span>Overs Completed</span><strong>{overs}</strong></div>
              <div className="summary-row"><span>Run Rate</span><strong>{runRate}</strong></div>
              <div className="summary-row"><span>Wickets Fallen</span><strong>{wickets}</strong></div>
              <div className="summary-row"><span>Total Deliveries</span><strong>{balls.length}</strong></div>
            </div>

            <div className="panel recent-panel">
              <div className="panel-heading">
                <div><Target size={19} /><h2>Recent Deliveries</h2></div>
              </div>

              <div className="recent-grid">
                {recentBalls.slice(0, 6).map(ball => (
                  <div key={ball.seq} className={`ball-chip ${getBallClass(ball)}`}>
                    {getBallLabel(ball)}
                  </div>
                ))}
                {recentBalls.length === 0 && <p>Waiting for deliveries...</p>}
              </div>

              <p className="legend">
                <span>4 = Four</span><span>6 = Six</span><span>W = Wicket</span>
              </p>
            </div>

            <div className="panel">
              <div className="panel-heading">
                <div><CircleDot size={19} /><h2>At the Crease</h2></div>
              </div>
              <div className="summary-row">
                <span>Striker</span>
                <strong>{scorecard?.striker || "—"}</strong>
              </div>
              <div className="summary-row">
                <span>Non-striker</span>
                <strong>{scorecard?.nonStriker || "—"}</strong>
              </div>
              <div className="summary-row">
                <span>Bowler</span>
                <strong>{scorecard?.currentBowler || "—"}</strong>
              </div>
            </div>
          </aside>
        </section>

        <section className="panel scorecard-panel" id="scorecard">
          <div className="panel-heading">
            <div><Trophy size={19} /><h2>Match Scorecard</h2></div>
            <span className="innings-label">
              {scorecard?.innings || 1}st Innings
            </span>
          </div>

          <div className="tabs">
            <button
              className={tab === "commentary" ? "active" : ""}
              onClick={() => setTab("commentary")}
            >
              Batting
            </button>

            <button
              className={tab === "scorecard" ? "active" : ""}
              onClick={() => setTab("scorecard")}
            >
              Innings Summary
            </button>

            <button
              className={tab === "bowling" ? "active" : ""}
              onClick={() => setTab("bowling")}
            >
              Bowling
            </button>
          </div>

          {tab === "commentary" && (
            <div className="scorecard-content">
              <h3 className="table-title">India Batting</h3>

              <div className="table-scroll">
                <table className="player-table">
                  <thead>
                    <tr>
                      <th>Batter</th>
                      <th>R</th>
                      <th>B</th>
                      <th>4s</th>
                      <th>6s</th>
                      <th>SR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scorecard?.batting.map((player, index) => (
                      <tr key={`${player.name}-${index}`}>
                        <td>
                          <strong>{player.name}</strong>
                          <small>{player.status}</small>
                        </td>
                        <td>{player.runs}</td>
                        <td>{player.balls}</td>
                        <td>{player.fours}</td>
                        <td>{player.sixes}</td>
                        <td>{player.strikeRate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!scorecard?.batting.length && (
                <p className="empty">Waiting for batting data...</p>
              )}
            </div>
          )}

          {tab === "scorecard" && (
            <div className="scorecard-content">
              <div className="summary-row">
                <span>India – Innings Score</span><strong>{score}</strong>
              </div>
              <div className="summary-row">
                <span>Overs</span><strong>{overs}</strong>
              </div>
              <div className="summary-row">
                <span>Run Rate</span><strong>{runRate}</strong>
              </div>
              <div className="summary-row">
                <span>Recorded Deliveries</span><strong>{balls.length}</strong>
              </div>
              <div className="summary-row">
                <span>Fours</span>
                <strong>{balls.filter(b => b.runs === 4).length}</strong>
              </div>
              <div className="summary-row">
                <span>Sixes</span>
                <strong>{balls.filter(b => b.runs === 6).length}</strong>
              </div>
              <div className="summary-row">
                <span>Wickets</span>
                <strong>{wickets}</strong>
              </div>
              <div className="summary-row">
                <span>Extras</span>
                <strong>{balls.reduce((sum, b) => sum + b.extras, 0)}</strong>
              </div>
            </div>
          )}

          {tab === "bowling" && (
            <div className="scorecard-content">
              <h3 className="table-title">Australia Bowling</h3>

              <div className="table-scroll">
                <table className="player-table">
                  <thead>
                    <tr>
                      <th>Bowler</th>
                      <th>O</th>
                      <th>R</th>
                      <th>W</th>
                      <th>Eco</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scorecard?.bowling.map((player, index) => (
                      <tr key={`${player.name}-${index}`}>
                        <td><strong>{player.name}</strong></td>
                        <td>{player.overs}</td>
                        <td>{player.runs}</td>
                        <td>{player.wickets}</td>
                        <td>{player.economy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {!scorecard?.bowling.length && (
                <p className="empty">Waiting for bowling data...</p>
              )}
            </div>
          )}
        </section>

        <footer className="footer">
          <div className="logo">
            <Activity size={22} /> KRIK<span>BUZZ</span><small>LIVE</small>
          </div>
          <p>Every ball. Every moment. Every emotion.</p>
          <span>© 2026 Krikbuzz Live • Demo Simulator</span>
        </footer>
      </main>
    </div>
  );
}

export default App;