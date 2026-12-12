# card-shop-bot — 卡店求生錄 無頭 UI 自動玩家

用真實網頁 UI 點擊遊玩「卡店求生錄 Card Shop Survival」（https://survival.vinciworld.xyz/campaign）。只點按鈕，速度用遊戲內的倍速選單；不直接打 API、不改 JS／計時器、不按分享／X 按鈕。

## 安裝

```bash
npm install
# 需要本機安裝 Google Chrome（預設路徑 /opt/google/chrome/chrome）
```

## 登入

使用已登入的 Chrome profile（`common.mjs` 的 `PROFILE`，預設 `/home/box/chrome-profile/bot-profile`），也可用 `--profile <路徑>` 指定。平行模式會從 bot-profile 複製出各 worker 的 profile（`bot-w1…N`）。

`common.mjs` 內含本機用的 proxy 參數（`--proxy-server=...`），其他環境請依需求移除或修改。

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
