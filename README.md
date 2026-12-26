# Krikbuzz-Live# Krikbuzz Live 🏏

A real-time, mobile-first live cricket match centre built for fans who want to follow every ball together without missing a beat.

When a match is on, everyone opens the same screen at the same second. **Krikbuzz Live** delivers score updates in under a second over WebSockets, automatically replays any missed balls in exact order if your connection drops, and keeps the match alive with AI commentary, over predictions, fan chat, and grounded match Q&A.

## What It Does

- **Always-Live Demo Match:** A built-in ball simulator drives a continuous demo match (`demo`) that drops at least one ball every 3 seconds, looping forever so anyone can test the live experience right away.
- **Live Scoreboard & Ball-by-Ball Feed:** Tracks runs, wickets, overs (legal balls only), and run rate accurately to the ball, with every delivery stored sequentially.
- **Sub-Second Realtime & Catch-Up Replay:** WebSocket updates fan out to all connected fans in under a second. If a fan loses network and reconnects, their client sends the last received sequence number (`seq`) and gets every missed ball in order before resuming live updates.
- **Over-by-Over Predictions & Leaderboard:** Before each over begins, fans can predict the run bucket (`0-5`, `6-10`, or `11+`). Predictions lock once the over starts (one per fan per over) and score automatically after the over (10 points for exact, 3 points for adjacent).
- **Moderated Fan Chat:** Live per-match chat with rate limiting (5 messages per 10 seconds) and AI moderation that blocks abusive messages (HTTP `422`).
- **Grounded AI Commentary & "Ask the Match":** Generates a concise line of commentary for every ball without slowing down the live feed. Fans can also ask questions like *"Who is the top scorer?"* and get answers pulled strictly from stored match data—never inventing stats or guessing.
- **Auth & Roles:** Signup/login using Bearer tokens with server-enforced `fan` and `admin` roles.

## Setup & Installation

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/](https://github.com/)<your-username>/<your-repo>.git
   cd <your-repo>
