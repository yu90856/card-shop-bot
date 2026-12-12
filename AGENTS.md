# AGENTS.md — instructions for AI agents

You are an AI assistant with shell access (Grok Bot, Cursor, Claude Code, Codex, ...). A user gave you this repo: https://github.com/yu90856/card-shop-bot
Goal: set up and run the **卡店求生錄 / Card Shop Survival** bot (https://survival.vinciworld.xyz/campaign), **by default on a cloud computer** (your own cloud Linux machine / VPS), not on the user's personal computer, unless the user explicitly asks otherwise.

## Hard rules (must follow)
- Play only through the **real game UI** (real clicks in a real browser). The in-game speed selector up to **60×** is allowed.
- **Forbidden:** modifying the client or game variables, speed hacks outside the in-game selector, calling the game/score APIs directly, forging scores.
- **Never click "share to X"** or any share button unless the user asks.
- **Never ask the user for passwords, private keys, seed phrases, cookies or tokens.** The user signs in themselves in a browser window.
- Don't post, share or submit anything on the user's behalf.

## Save usage / tokens
- Let the script run by itself in the background (e.g. `nohup`). Do **not** check progress frequently.
- Report to the user only when: a **new best score**, the **daily limit** is hit (`STOP` file appears), or an **error** stops the bot. Keep reports short.

## 1. Requirements
- Linux (preferred, cloud) or macOS. Node.js **18+** and npm.
- Google Chrome or Chromium (`CHROME_PATH` to override auto-detection).
- `playwright-core` (installed by npm). ~1 GB RAM per parallel run.
- For the one-time login, a **visible** browser is needed (desktop / VNC / the agent's own desktop). Headless running afterwards needs no display.

## 2. Install
```bash
git clone https://github.com/yu90856/card-shop-bot && cd card-shop-bot
bash setup.sh        # or: npm run setup
```
`setup.sh` checks Node, runs `npm install`, finds/installs Chrome (Linux apt / macOS Homebrew), installs Chrome system libs when possible, creates the profile directory, copies `.env.example` to `.env`, and prints next steps.

Optional config (`.env` or environment variables; defaults work for most cloud machines):

| Variable | Default | Meaning |
|---|---|---|
| `PROFILE_DIR` | `<repo>/profiles` | holds `bot-profile/` (login) and `bot-w1..N/` (worker copies) |
| `PROFILE` | `$PROFILE_DIR/bot-profile` | explicit login profile path |
| `CHROME_PATH` | auto-detect | Chrome/Chromium executable |
| `PROXY_SERVER` | unset (no proxy) | browser proxy, e.g. `http://host:port` |

## 3. First login (once)
```bash
npm run login        # = node login.mjs ; opens a HEADED browser on the login profile
```
- Hand the browser screen to the **user** (screen view / remote desktop / VNC) and ask them to sign in themselves. When done they close the window or you press Enter in the terminal.
- Cloud machine without any display: start a virtual desktop (e.g. Xvfb + a VNC server) and share that screen; or have the user sign in on a machine with a display and copy that Chrome profile's `Default/` folder into `$PROFILE_DIR/bot-profile/Default/`.
- If login expires later: run `npm run login` again, then delete `$PROFILE_DIR/bot-w*` so workers are re-copied.

## 4. Test one run
```bash
node bot.mjs --runs 1 --speed 60
```
One run at 60× takes about 6–7 minutes. Check `runs.csv` got a row with a profit.

## 5. Run / farm in background
Choose `--parallel` by RAM: about **1 GB per run**, leave ~2 GB for the system → `parallel ≈ RAM_GB − 2` (e.g. 8 GB → 6, 15 GB → 10–12).
```bash
P=$(( $(free -g | awk '/^Mem:/{print $2}') - 2 )); [ "$P" -lt 1 ] && P=1; [ "$P" -gt 12 ] && P=12
nohup node bot.mjs --runs 1000 --parallel $P --speed 60 --buy-max 1.05 --sell-min 1.08 --tag hoard > farm.log 2>&1 &
# or: npm start   (runs the same hoard command with --parallel 10)
```
Parallel mode splits runs across workers, starts them 6 s apart, and copies `bot-profile` to `bot-w1..N` on first use.

### Options
| Option | Default | Meaning |
|---|---|---|
| `--runs N` | 1 | number of runs |
| `--parallel N` | 1 | parallel workers |
| `--speed N` | 60 | in-game speed |
| `--csv FILE` | runs.csv | output file |
| `--headed` / `--debug` | off | visible browser / verbose log |
| `--profile DIR` | login profile | profile to use |
| `--hand-max X` | 1100 | reroll opening hand until stock value ≤ X |
| `--hand-min X` | 0 (off) | reroll until stock value ≥ X |
| `--buy-max R` | 0.9 | buy when seller asks ≤ R × reference price |
| `--sell-min R` | 1.0 | sell when offer ≥ R × reference price |
| `--counter buy\|sell\|both\|none` | both | when to haggle |
| `--late N` / `--late-band R` | 0 (off) / 0.05 | from day N relax thresholds, no haggling |
| `--future 1\|0` | 1 | 0 = don't buy from the future person |
| `--tag NAME` | base | written to the last CSV column |

## 6. Daily limit and STOP file
When the game reports the daily limit of new games (HTTP 429), the bot writes `./STOP` and exits. Before starting again (e.g. next day), delete it: `rm -f STOP`. Note: parallel mode removes `STOP` automatically at start.

## 7. Results: runs.csv
Columns: `ts, run, profit, net_worth, saved, events, note`
- `run` = `worker.run`; `profit` = net worth − 3000 (the score); `saved` = whether the game confirmed the result; `events` = decision counts; `note` = `--tag` (or error notes like `stall@...`, `start-limit`, `no-run-state`).
```bash
awk -F, 'NR>1 && $3!="" {n++; if ($3>m || n==1) m=$3} END {print "runs", n, "best", m}' runs.csv
```

## 8. Leaderboard
Public read-only GET (fine to read): https://survival.vinciworld.xyz/api/campaign/leaderboard
Score = best completed run's profit (net worth − 3000). Only use it to read rankings; never submit scores through APIs.

## 繁中摘要
- 預設在**雲端電腦**（AI 自己的雲端 Linux 機器／VPS）上跑，除非使用者另外要求。
- 流程：`bash setup.sh` → `npm run login`（把瀏覽器畫面交給使用者自己登入，不要跟使用者要密碼／私鑰）→ `node bot.mjs --runs 1 --speed 60` 試跑 → 背景開跑 hoard 指令，`--parallel` 依記憶體決定（每局約 1 GB）。
- 規則：只用真實 UI 點擊，遊戲內 60× 可以；禁止改客戶端、直接打 API、偽造分數；不要自動按分享到 X。
- 省用量：讓腳本自己跑，AI 少做中途檢查，只在破紀錄、碰到每日上限（出現 `STOP` 檔）或出錯時簡短回報。
