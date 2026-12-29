# GSAT.EXE — 學測倒數終端機

給高中電腦教室長時間展示用的學測倒數網頁：左邊倒數、右邊搞笑語錄、復古 CRT 終端機風格。
純 HTML／CSS／JavaScript，不需要伺服器程式、帳號、資料庫或網路。

## 檔案說明

```
gsat-countdown/
├── index.html              主頁（網頁伺服器或直接雙擊皆可）
├── css/style.css
├── js/
│   ├── app.js              主程式：載入資料、快捷鍵、狀態列
│   ├── countdown.js        倒數計算與階段判斷
│   ├── quotes.js           洗牌與語錄輪播
│   └── settings.js         設定面板與 localStorage
├── data/
│   ├── config.json         ★ 考試日期與預設值（換年度只改這裡）
│   ├── quotes.json         ★ 語錄資料庫（110 則）
│   └── data.js             自動產生的資料快照（供直接雙擊 index.html 使用）
├── assets/fonts/           子集化字型（JetBrains Mono、Noto Sans TC，OFL 授權）
├── dist/gsat-offline.html  ★ 單檔離線版（可直接雙擊開啟）
├── tools/
│   ├── build_offline.py    產生單檔離線版
│   └── build_fonts.py      重新子集化字型（新增語錄後可選擇執行）
├── tests/run-tests.js      自動化測試
└── TESTING.md              功能測試紀錄
```

## 快捷鍵

畫面上沒有按鈕，全部用鍵盤操作：

| 按鍵 | 功能 |
|---|---|
| `F` | 切換全螢幕 |
| `Space` | 下一則語錄 |
| `P` | 暫停／恢復語錄輪播（不影響倒數） |
| `S` | 開啟／關閉設定面板 |
| `Esc` | 關閉設定面板（全螢幕時由瀏覽器退出全螢幕） |

設定面板可調整：輪播間隔（5～120 秒）、CRT 特效、打字機動畫、文字亮度、恢復預設值。
設定只存在該台電腦瀏覽器的 localStorage，每台電腦各自獨立。

## 部署方式

### A. 校內網站部署（建議）

把整個 `gsat-countdown/` 資料夾放到校內 Web Server（IIS、Apache、Nginx、NAS 的網頁服務皆可），
所有電腦開同一個網址，例如 `http://web.school.local/gsat-countdown/`。
修改 `data/*.json` 後，各電腦重新整理即可生效。

> 臨時測試可在資料夾內執行 `python3 -m http.server 8000`，再開 `http://localhost:8000/`。

### B. 本機離線部署

把 `dist/gsat-offline.html` 複製到每台電腦，直接雙擊開啟。
這個檔案已內嵌所有 CSS、JavaScript、字型、設定與語錄，不需要網路，也不受瀏覽器 file:// 讀取 JSON 的限制。

> 也可以直接雙擊 `index.html`：瀏覽器會擋本機 JSON 讀取，此時程式改讀 `data/data.js` 快照。
> 因此**修改 JSON 後務必執行 `python3 tools/build_offline.py`**，同時更新 `data.js` 與離線版。
> （經網頁伺服器開啟時一律讀取 JSON，修改後重新整理即生效。）

### C. 開機自動開啟

Windows：在「執行」輸入 `shell:startup`，在開啟的資料夾內建立捷徑，目標填入下列其一：

```
"C:\Program Files\Google\Chrome\Application\chrome.exe" --start-fullscreen "http://web.school.local/gsat-countdown/"
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --start-fullscreen "file:///C:/GSAT/gsat-offline.html"
```

- `--start-fullscreen`：開啟即全螢幕，學生仍可按 F11 或 Esc 離開，**建議使用**。
- `--kiosk`：無法用一般方式離開，只建議用在無人操作的展示機。網頁本身不會鎖定電腦。

macOS：系統設定 → 一般 → 登入項目，加入瀏覽器並將首頁設為此網址。

## 維護

### 更換考試年度

只需修改 `data/config.json`：

```json
"examYear": 117,
"targetDate": "2028-01-21T09:20",
"targetNote": "依大考中心公告填寫"
```

- `targetDate` 為**台北當地時間**（依 `timezone` 解讀），格式 `YYYY-MM-DDTHH:mm`。也可直接寫 `2028-01-21T09:20:00+08:00`。
- 填的是**學測第一天第一節開始時間**。
- 改完後執行 `python3 tools/build_offline.py`，更新 `data/data.js` 與離線版。

> ⚠️ 目前設定：116 學測 2027/01/22（五）～01/24（日）。日期取自大考中心公告的簡章，
> 但**第一節 09:20 是依往年慣例推定**，正式部署前請以大考中心公告的考程表確認。

### 新增／修改／刪除語錄

編輯 `data/quotes.json`，每則格式：

```json
{ "id": "gsat-023", "category": "gsat", "text": "語錄內容" }
```

- `id` 不可重複（建議「分類-流水號」）。
- `category` 必須是檔案上方 `categories` 中的 key：`anti` 反雞湯、`dark` 黑色幽默、`gsat` 學測限定、`roast` 先嘲諷再鼓勵、`code` 電腦與程式。
- 改完執行 `node tests/run-tests.js` 檢查格式，再執行 `python3 tools/build_offline.py` 更新 `data.js` 與離線版。
- 語錄內容規範：可以自嘲、反諷、荒謬，但不針對特定學生、外貌、家庭背景或個人能力，也不要把成績和人生價值畫上等號。

字型只內含目前用到的字。若新語錄有罕用字，畫面會自動改用系統字型顯示（不影響使用）；
想統一字型可執行 `tools/build_fonts.py`（需要 `pip install fonttools` 和原始字型檔，用法見檔案開頭說明）。

### 其他 config.json 欄位

| 欄位 | 說明 |
|---|---|
| `examName` | 顯示在底部狀態列 |
| `timezone` | 固定 `Asia/Taipei` |
| `quoteInterval` | 語錄切換間隔（毫秒），預設 15000 |
| `shuffleQuotes` | `true` 洗牌播放；`false` 依序播放（起點仍隨機） |
| `crtEffect` / `typingEffect` | 特效預設值（各電腦可在設定面板個別調整） |
| `soundEnabled` | 保留欄位，本版不播放任何音效 |
| `statusInterval` / `statusMessages` | 頂部趣味狀態訊息與切換間隔 |

## 測試

```bash
node tests/run-tests.js                       # 倒數、階段、洗牌、資料格式（含模擬 24 小時運作）
```

模擬特定時間的畫面（只影響該次開啟，不會改到設定）：

```
index.html?simulate=2027-01-21T12:00          # FINAL COUNTDOWN
gsat-offline.html?simulate=2027-01-22T09:21   # MISSION START
```

## 隱私與資源

- 不使用廣告、追蹤器、第三方分析，不蒐集任何資料，不需要額外瀏覽器權限。
- 不載入任何外部網路資源。
- 倒數每秒計算一次但只在數字改變時更新畫面；CRT 特效為靜態圖層，長時間展示時可在設定面板關閉。
- 系統支援 `prefers-reduced-motion`：會關閉打字動畫、淡出與游標閃爍。
