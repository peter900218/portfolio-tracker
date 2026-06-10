# Portfolio Tracker API

## Topic

**RESTful API Design — 以即時股價查詢與投資組合管理為核心**

本專案以 REST（Representational State Transfer）架構風格為主題，實作一套完整的後端 API 服務，並搭配網頁前端介面，讓使用者無需透過終端機即可操作。透過本專案，實際體現 REST 的核心設計原則，包含統一介面（Uniform Interface）、無狀態性（Statelessness）、可快取性（Cacheability）以及分層系統（Layered System）。

---

## Purpose

現代 Web 服務幾乎都以 REST API 作為前後端溝通的橋樑。本專案的目的在於：

1. **理解 REST 設計原則**：透過實作真實可運行的 API，掌握資源命名、HTTP 動詞語意（GET / POST / PATCH / DELETE）、HTTP 狀態碼的正確使用（201、204、401、404、422）。
2. **體驗 API 快取機制**：以 `X-Cache` response header 展示快取命中（HIT）與未命中（MISS）的實際效果，呼應 REST 的 Cacheability 約束。
3. **實作 JWT 無狀態認證**：JWT（JSON Web Token）完全符合 REST 的 Stateless 原則——伺服器不儲存 Session，每次請求均透過 Token 自行攜帶身份資訊。
4. **區分資源類型**：區分 CRUD 型資源（`/portfolios`、`/holdings`）與計算型資源（`/portfolios/:id/summary`），探討非 CRUD 操作如何融入 REST 設計。

---

## Implementation Description and Screenshot

### 系統架構

```
portfolio-tracker/
├── public/
│   └── index.html          # 單頁前端應用（Vanilla JS SPA）
├── src/
│   ├── app.js              # Express 主程式，路由掛載
│   ├── db/
│   │   ├── schema.sql      # SQLite 資料表定義
│   │   └── index.js        # 資料庫連線模組（WAL 模式）
│   ├── middlewares/
│   │   ├── auth.js         # JWT Bearer Token 驗證
│   │   └── errorHandler.js # 統一錯誤格式回應
│   ├── routes/
│   │   ├── auth.js         # POST /auth/register, /auth/login
│   │   ├── stocks.js       # GET /stocks/:symbol, /stocks/:symbol/history
│   │   ├── portfolios.js   # CRUD /portfolios + GET /portfolios/:id/summary
│   │   └── holdings.js     # /portfolios/:id/holdings CRUD
│   └── services/
│       └── yahooFinance.js # yahoo-finance2 封裝 + node-cache 快取層
├── .env                    # 環境變數（PORT、JWT_SECRET、CACHE_TTL）
└── package.json
```

### 技術棧

| 層次 | 技術 |
|------|------|
| 執行環境 | Node.js v24 (nvm) |
| Web 框架 | Express 5 |
| 資料庫 | SQLite（better-sqlite3，WAL 模式） |
| 快取 | node-cache（記憶體快取，TTL 60 秒） |
| 認證 | JWT（jsonwebtoken + bcrypt） |
| 股價來源 | yahoo-finance2（串接 Yahoo Finance 公開 API） |
| 前端 | Vanilla HTML/CSS/JavaScript（SPA，無框架依賴） |

### 資料庫 Schema

```sql
-- 使用者帳號
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,      -- bcrypt hash
  created_at TEXT DEFAULT (datetime('now'))
);

-- 投資組合
CREATE TABLE portfolios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- 持倉
CREATE TABLE holdings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  portfolio_id INTEGER NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,      -- 股票代碼，例：AAPL
  shares REAL NOT NULL,
  cost_price REAL NOT NULL,  -- 買入均價
  bought_at TEXT NOT NULL
);
```

### API 端點一覽

| Method | 路徑 | 說明 | 認證 |
|--------|------|------|------|
| POST | `/auth/register` | 使用者註冊 | 否 |
| POST | `/auth/login` | 登入取得 JWT Token | 否 |
| GET | `/stocks/:symbol` | 即時股價查詢（60 秒快取） | 否 |
| GET | `/stocks/:symbol/history?from=&to=` | 歷史 K 線資料 | 否 |
| GET | `/portfolios` | 列出所有投資組合 | 是 |
| POST | `/portfolios` | 建立投資組合 | 是 |
| GET | `/portfolios/:id` | 取得單一投資組合 | 是 |
| PATCH | `/portfolios/:id` | 修改投資組合名稱／描述 | 是 |
| DELETE | `/portfolios/:id` | 刪除投資組合 | 是 |
| GET | `/portfolios/:id/summary` | 即時損益摘要（計算型資源） | 是 |
| GET | `/portfolios/:id/holdings` | 列出持倉 | 是 |
| POST | `/portfolios/:id/holdings` | 新增持倉 | 是 |
| DELETE | `/portfolios/:id/holdings/:hid` | 刪除持倉 | 是 |

### REST 設計重點實作

**1. HTTP 狀態碼的語意使用**

```
POST /portfolios       → 201 Created  + Location: /portfolios/1
DELETE /portfolios/:id → 204 No Content（無 body）
GET /portfolios/999    → 404 Not Found + 統一錯誤格式
POST（欄位缺少）        → 422 Unprocessable Entity + details 欄位說明
GET（未帶 Token）       → 401 Unauthorized
```

**2. 快取機制（Cacheability）**

```
第一次請求：X-Cache: MISS  → 向 Yahoo Finance 取得即時資料
60 秒內再次請求：X-Cache: HIT → 直接從記憶體快取回傳
```

**3. 計算型資源 vs CRUD 資源**

`GET /portfolios/:id/summary` 是一個計算型資源：它不對應資料庫中的單一資料列，而是即時抓取每筆持倉的當前股價、計算損益後組成回應。使用 `GET` 而非 `POST`，符合 REST 的讀取語意。

```json
{
  "portfolio_id": 1,
  "name": "科技股組合",
  "total_cost": 3400.00,
  "total_market_value": 4922.55,
  "total_gain_loss": 1522.55,
  "total_gain_loss_pct": 44.78,
  "holdings": [
    {
      "symbol": "AAPL",
      "shares": 10,
      "cost_price": 150.00,
      "current_price": 290.55,
      "market_value": 2905.50,
      "gain_loss": 1405.50,
      "gain_loss_pct": 93.70
    }
  ]
}
```

**4. 無狀態認證（Statelessness）**

每次請求均在 `Authorization` header 中攜帶 JWT Token，伺服器不保存 Session 狀態，符合 REST Stateless 約束：

```
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

### Screenshot

> 以下截圖為本機執行 `http://localhost:3000` 的實際畫面。

**登入頁面**

![登入頁面](screenshots/login.png)

**股票即時查詢**

![股票查詢](screenshots/stock-quote.png)

**投資組合總覽**

![投資組合總覽](screenshots/dashboard.png)

**投資組合損益詳情**

![損益詳情](screenshots/portfolio-detail.png)

---

## Project URL

- **本機執行網址：** `http://localhost:3000`
- **原始碼路徑：** `~/portfolio-tracker/`
- **股價資料來源：** Yahoo Finance（透過 `yahoo-finance2` 套件串接）

### 啟動方式

```bash
# 進入專案目錄
cd ~/portfolio-tracker

# 載入 nvm 並啟動（需 Node.js >= 22）
export NVM_DIR="$HOME/.nvm" && \. "$NVM_DIR/nvm.sh"
npm start

# 開發模式（檔案變更自動重啟）
npm run dev
```

---

## Discussion

### REST vs 其他 API 風格

| 比較面向 | REST | GraphQL | gRPC |
|---------|------|---------|------|
| 資料擷取 | 固定 endpoint，可能 over/under-fetch | 精確指定欄位 | 需定義 proto |
| 快取 | HTTP 原生支援（CDN 可直接快取 GET） | 困難（POST 為主） | 困難 |
| 學習曲線 | 低，直觀 | 中 | 高 |
| 適合場景 | 資源導向、公開 API | 複雜查詢、前端驅動 | 微服務間通訊 |

本專案選擇 REST 的原因：股票查詢與投資組合操作都是以「資源」為中心的操作，非常符合 REST 的資源模型；且 HTTP 快取機制可直接應用於股價查詢，降低對外部 API 的請求頻率。

### 設計取捨

**持倉 URL 設計**

使用巢狀路由 `/portfolios/:id/holdings` 而非扁平 `/holdings?portfolio_id=1`，原因是持倉（Holding）必須從屬於投資組合（Portfolio）才有意義，巢狀 URL 明確表達了資源的從屬關係，也讓授權邏輯更直觀（先驗證使用者擁有該組合，再操作其持倉）。

**PUT vs PATCH**

修改投資組合時選用 `PATCH` 而非 `PUT`，因為 `PUT` 語意是「完整替換資源」（需提供所有欄位），而 `PATCH` 代表「部分更新」。由於使用者通常只需修改名稱或描述其中一個，`PATCH` 更符合實際使用情境。

**快取策略**

股價快取設計在 Application Layer（記憶體快取）而非 HTTP `Cache-Control` header，原因是股價 API 為第三方服務，無法控制其 response header；且快取 TTL 需要在伺服器端統一管理。實務上若要部署到生產環境，可進一步改用 Redis 取代記憶體快取，以支援多實例水平擴展。

### 未來可延伸的方向

- **HATEOAS（Hypermedia as the Engine of Application State）**：在回應中附帶相關操作連結，達到 REST 成熟度模型的第三級（Level 3）。
- **API Versioning**：以 `/v1/portfolios` 路由前綴管理 API 版本，避免未來更新破壞現有客戶端。
- **OpenAPI / Swagger 文件**：整合 `swagger-ui-express` 自動產生互動式 API 文件。
- **Rate Limiting**：加入 `X-RateLimit-Remaining` header，限制對股價查詢端點的請求頻率。
- **ETag + 條件式請求**：對 `/portfolios/:id` 加入 `ETag` header，支援 `If-None-Match` 條件式請求，節省不必要的資料傳輸。

---

## References

1. **Fielding, R. T. (2000).** *Architectural Styles and the Design of Network-based Software Architectures.* (PhD Dissertation, UC Irvine). — REST 架構風格的原始論文，定義了 Stateless、Cacheable、Uniform Interface 等六大約束。

2. **Richardson, L., & Ruby, S. (2007).** *RESTful Web Services.* O'Reilly Media. — Richardson Maturity Model（REST 成熟度模型 Level 0–3）的提出來源。

3. **MDN Web Docs — HTTP response status codes.**
   https://developer.mozilla.org/en-US/docs/Web/HTTP/Status

4. **MDN Web Docs — HTTP caching.**
   https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching

5. **RFC 7519 — JSON Web Token (JWT).** IETF.
   https://datatracker.ietf.org/doc/html/rfc7519

6. **Express.js Official Documentation.**
   https://expressjs.com/

7. **better-sqlite3 — Fast and simple SQLite3 for Node.js.**
   https://github.com/WiseLibs/better-sqlite3

8. **yahoo-finance2 — Yahoo Finance API for Node.js.**
   https://github.com/gadicc/yahoo-finance2

9. **node-cache — Simple and fast NodeJS internal caching.**
   https://github.com/node-cache/node-cache

10. **OWASP REST Security Cheat Sheet.**
    https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html
