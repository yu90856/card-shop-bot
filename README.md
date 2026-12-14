# card-shop-bot — 卡店求生錄 無頭 UI 自動玩家

> **給 AI 的一句話：** 把這個 repo 連結貼給你的 AI 助手，說「照 AGENTS.md 幫我在雲電腦配置並開跑」。
> AI 設定說明見 [AGENTS.md](AGENTS.md)（English, with 繁中摘要）。


用真實網頁 UI 點擊遊玩「卡店求生錄 Card Shop Survival」（https://survival.vinciworld.xyz/campaign）。只點按鈕，速度用遊戲內的倍速選單；不直接打 API、不改 JS／計時器、不按分享／X 按鈕。

## 安裝

需要 Node.js 18+ 與 Google Chrome（或 Chromium）。Linux／macOS 皆可。

```bash
bash setup.sh      # 或 npm run setup：檢查 node、npm install、安裝瀏覽器依賴、建立 profile 目錄
```

## 登入

```bash
npm run login      # 或 node login.mjs：開一個有畫面的瀏覽器
```

請**使用者自己**在打開的瀏覽器視窗登入遊戲，完成後關閉視窗或按 Enter。不要把密碼交給 AI。

登入存在 Chrome profile：預設 `<repo>/profiles/bot-profile`，可用環境變數 `PROFILE_DIR`（或 `PROFILE`）更改，單次執行也可用 `--profile <路徑>` 指定。平行模式會從 bot-profile 複製出各 worker 的 profile（`PROFILE_DIR/bot-w1…N`）。登入過期就重新 `npm run login`，並刪掉 `bot-w*` 讓它重新複製。

設定可用 `.env`（參考 `.env.example`）或環境變數：`PROFILE_DIR`、`PROFILE`、`CHROME_PATH`、`PROXY_SERVER`（未設＝不用 proxy）。

原本這台雲電腦的設定方式：`PROFILE_DIR=/home/box/chrome-profile`、`PROXY_SERVER=http://127.0.0.1:8791`，行為與舊版相同。

## 執行

```bash
node bot.mjs --runs 5 --speed 60 --csv runs.csv
# 平行：局數平均分給各 worker，每個間隔 6 秒啟動
node bot.mjs --runs 10 --parallel 4 --speed 60
```

### 目前推薦指令（hoard 策略）

```bash
node bot.mjs --runs 1000 --parallel 10 --speed 60 --buy-max 1.05 --sell-min 1.08 --tag hoard
```

## 參數

| 參數 | 預設 | 說明 |
|---|---|---|
| `--runs N` | 1 | 局數 |
| `--parallel N` | 1 | 同時跑的 worker 數 |
| `--speed N` | 60 | 遊戲內倍速 |
| `--csv 檔名` | runs.csv | 結果輸出 |
| `--headed` | 關 | 顯示瀏覽器視窗 |
| `--debug` | 關 | 詳細 log |
| `--hand-max X` | 1100 | 開局重抽，直到存貨總值 ≤ X（最多 15 次） |
| `--hand-min X` | 0（關） | 設定後改為重抽直到存貨總值 ≥ X（開局挑貴卡） |
| `--buy-max R` | 0.9 | 買入：對方開價 ≤ R × 參考價就直接接受 |
| `--sell-min R` | 1.0 | 賣出：對方出價 ≥ R × 參考價才接受 |
| `--counter buy\|sell\|both\|none` | both | 哪些交易會主動還價（`none` ＝ 不壓價） |
| `--late N` | 0（關） | 從第 N 個交易日起放寬門檻，接受參考價 ± `--late-band` 內的交易，且不再還價 |
| `--late-band R` | 0.05 | 配合 `--late` 的放寬幅度 |
| `--future 1\|0` | 1 | `0` ＝ 不跟未來人買 |
| `--tag 名稱` | base | 寫入 runs.csv 最後一欄（note），用來標記策略 |

## npm scripts

- `npm run setup`：執行 `setup.sh`
- `npm run login`：開啟瀏覽器讓使用者登入
- `npm start`：以 hoard 推薦參數背景掛機（`--parallel 10`，請依記憶體調整，每局約 1 GB）

## 其他行為

- 未來人預言／拍賣結果等「知道了」結果對話框會自動關閉（這類對話框會擋住遊戲時鐘）。
- 碰到「Daily limit of new games reached」（429）會停止，並寫入 `./STOP`；下次跑前要先刪掉。
- 卡住超過 20 秒沒變化會重新載入頁面（從伺服器紀錄繼續）。
- CSV 欄位：`ts,run(worker.run),profit,net_worth,saved,events,note`

## 策略比較（12/12）

| 策略 | 局數 | 中位數 | 最高 |
|---|---:|---:|---:|
| 原策略（預設參數） | 100 | 832 | 3,079 |
| hoard（`--buy-max 1.05 --sell-min 1.08`） | 28 | 794 | 3,232 |
| nocounter（不壓價） | 9 | 941 | — |
| rich / nofuture | — | 較差 | — |

各策略差距不大，仍在運氣範圍內。

## v13 strategy, watchdog (added 2026-12-14)

- `--v13 1`: customer-EV decisions (temper table per regular; counter step 12%), shop events: wholesale/buyout/auction-send/fake-buy/future-buy/fair-small, refuse staff/investor/loan/grading.
- Other knobs: `--always-counter 1`, `--hand-big 1 [--hand-tries 15] [--hand-min 1500]`, `--fair-big 1`, `--abandon 200:2900,500:3300`.
- Stalls (e.g. 409 desync) reset the run and continue; each run logs net/cash every 50 days to `checkpoints.csv`.
- `watchdog.sh`: restarts the batch when no workers run or the log is idle >180s (e.g. after a VM pause). Single instance (flock); pause with `touch WATCH_OFF`. Env: `LOG`, `PAR`, `BOT_ARGS`.

```bash
setsid nohup ./watchdog.sh >/dev/null 2>&1 < /dev/null &
# optional auto-revive from any new shell:
echo '(pgrep -f card-shop-bot/watchdog.sh >/dev/null || setsid nohup /path/to/watchdog.sh >/dev/null 2>&1 < /dev/null &)' >> ~/.bashrc
```
