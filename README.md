# 小眾生存指南 (Niche Guide)

**English** | [中文](#中文版)

A daily trivia game for Taiwanese youth, inspired by [Krillion](https://krillion.io).

Each question has many correct answers, and the rarer your answer, the more points you get. Naming 台北101 as a Taipei landmark is safe and earns little. Naming something only a few players think of earns a lot.

The game is in Traditional Chinese and built around what young people in Taiwan actually talk about:

- **Internet memes and online culture**: PTT, Dcard, Threads, viral moments
- **Government and politics**: premiers, ministries, legislators, famous political moments
- **Gen Z life**: slang, idols, indie bands, YouTubers, campus life
- **Food**: night-market snacks, convenience-store items, drinks
- **Culture and places**: MRT stations, mountains, festivals, local traditions

This is a non-commercial learning project. The name is temporary.

> **Status:** in development. The core game loop, server-side answer checking, rarity scoring, database and admin review page work. The content pipeline is the current focus. No public launch yet.

## How to play

1. Each day there is a new question, for example 「寫出一個台灣獨立樂團」 ("Name a Taiwanese indie band").
2. Type one answer. If it isn't on the answer list, you see 「不在答案中」 ("not on the list") and can keep trying.
3. Your first valid answer locks in. You score points based on how rare that answer is among all players.

| Tier | Meaning | Points |
| --- | --- | --- |
| 大眾 | Mainstream: most people say this | 1 |
| 常見 | Common | 2 |
| 少見 | Uncommon | 4 |
| 小眾 | Niche | 7 |
| 超小眾 | Very niche | 10 |

## How it works

### Answer checking

Answers are checked on the server and never sent to the browser. Both the player's guess and every stored alias go through the same normalization:

1. NFKC (full-width characters become half-width)
2. Trim and lowercase
3. Simplified to Traditional (Taiwan) with `opencc-js`
4. A custom variant map (臺 → 台, 裏 → 裡, ...)
5. Strip spaces and punctuation

So 臺北, 台北, and 「台 北！」 all match the same answer. An exact alias match is tried first. If there is none, the guess is matched by toneless pinyin, so a homophone typo like 台北俥站 still finds 台北車站. The player is asked to confirm a pinyin match. Matching small typos (edit distance 1) is planned.

The input handles Chinese IMEs (注音) correctly: pressing Enter to pick a character candidate does not submit the guess.

### Rarity scoring

Before a question launches, every answer gets an estimated popularity $\hat{p}_a$. As players answer, that estimate is blended with live counts:

$$p_a = \frac{c_a + k\,\hat{p}_a}{N + k}, \quad k \approx 50$$

where $c_a$ is how many players gave answer $a$, and $N$ is the total number of answers. Early on, the estimate dominates. As more people play, real data takes over. Your score is locked at the moment you answer.

### Content pipeline

Building a good answer list is the hardest part of this game. Each question is defined by a YAML file in [`pipeline/topics/`](pipeline/topics/) that lists where its answers come from:

```yaml
question: 寫出一個台灣獨立樂團
sources:
  - type: wiki_award        # nominees scraped from each award page
    page: "第{n}屆金音創作獎"
    editions: [1, 16]
    heading: 最佳樂團獎
  - type: manual            # hand-picked additions
    names: [理想混蛋, 冰球樂團, ...]
expected_count: 60
```

[`pipeline/build_question.py`](pipeline/build_question.py) then:

1. **Collects answers** from the sources: CSV files, Wikipedia tables and navboxes, award pages and manual lists. It checks the total against `expected_count`, so a broken scraper fails loudly.
2. **Generates aliases** with an LLM: nicknames, abbreviations, common alternate spellings.
3. **Estimates popularity priors** by having an LLM score how likely a typical Taiwanese player is to think of each answer.
4. **Writes a JSON answer bank**, which I review and import into Postgres.

Steps 2 and 3 can run on the Groq API, or locally in Claude Code with `--claude`: the script writes the answer list to `pipeline/work/`, Claude Code fills in aliases and a popularity ranking following [`pipeline/prompts/CLAUDE_LLM_PROMPT.md`](pipeline/prompts/CLAUDE_LLM_PROMPT.md), and a second run turns the ranking into Zipf priors.

After launch, any guess that 3 or more players typed but that isn't on the list will be sent to an LLM each night, and valid ones get added to the list after review (planned).

## Tech stack

| Part | Tools |
| --- | --- |
| Web app and API | Next.js (App Router, Route Handlers), React, TypeScript, Tailwind CSS |
| Today's game state | Upstash Redis (answer lookup, live counts, rate limiting) |
| Source of truth | Postgres on Supabase, with Drizzle ORM |
| Content pipeline | Python, pandas, lxml, Groq LLM API or Claude Code |
| Homophone matching | pinyin-pro, opencc-js |
| Hosting | Vercel |

## Running locally

### Web app

Requires Node 22+.

```bash
npm install
```

Create `.env.local`:

```
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
DATABASE_URL=
MIGRATION_URL=
ADMIN_USERNAME=
ADMIN_PASSWORD=
```

```bash
npx drizzle-kit migrate   # create the database tables
npm run import            # load answer banks from data/questions/ into Postgres
npm run dev               # loads today's question into Redis, then starts the app
```

The admin review page is at `/admin`.

### Content pipeline

```bash
cd pipeline
python -m venv .venv
.venv/Scripts/activate     # Windows; use `source .venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
```

Create `pipeline/.env` with `GROQ_API_KEY=...`, then:

```bash
python build_question.py topics/16_taiwan_indie_bands.yaml
```

The output goes to `data/questions/`.

## Credits

Game idea inspired by [Krillion](https://krillion.io). This project uses its own name, design, tiers and questions.

Answer data comes mainly from Chinese Wikipedia (CC BY-SA), plus other public sources noted in each topic file.

---

## 中文版

[English](#小眾生存指南-niche-guide) | **中文**

一個為台灣Gen-Z設計的每日問答遊戲，靈感來自 [Krillion](https://krillion.io)。

每一題都有很多正確答案，答案越小眾，分數越高。問「台北的地標」時回答台北101 很安全，但分數不多；寫出只有少數人想得到的答案，才拿得到高分。

遊戲使用繁體中文，題目圍繞台灣年輕人真正在聊的東西：

- **網路迷因與網路文化**：PTT、Dcard、Threads、爆紅事件
- **政府與政治**：行政院長、部會、立委、經典政治場面
- **Z 世代生活**：流行語、偶像、獨立樂團、YouTuber、校園生活
- **美食**：夜市小吃、超商商品、手搖飲
- **文化與地方**：捷運站、山岳、節慶、在地傳統

這是一個非營利的學習專案，名稱也還沒定案。

> **目前進度：** 開發中。核心遊戲流程、伺服器端答案檢查、稀有度計分、資料庫和管理員審核頁面都已完成，目前的重點是題目產生流程，還沒有正式上線。

### 玩法

1. 每天有一個新題目，例如「寫出一個台灣獨立樂團」。
2. 輸入一個答案。如果不在答案清單裡，會顯示「不在答案中」，可以繼續猜。
3. 第一個正確答案會被鎖定，分數依照這個答案在所有玩家中有多少見來計算。

| 等級 | 意思 | 分數 |
| --- | --- | --- |
| 大眾 | 大部分人都會這樣答 | 1 |
| 常見 | 很多人會想到 | 2 |
| 少見 | 不太多人想到 | 4 |
| 小眾 | 只有少數人想到 | 7 |
| 超小眾 | 幾乎沒人想到 | 10 |

### 運作方式

#### 答案檢查

答案在伺服器端檢查，不會傳到瀏覽器。玩家的輸入和資料庫裡的每個別名，都會經過同一套正規化：

1. NFKC（全形字轉半形）
2. 去除前後空白、轉小寫
3. 用 `opencc-js` 簡轉繁（台灣用字）
4. 自訂異體字對照（臺 → 台、裏 → 裡……）
5. 移除空白和標點符號

所以「臺北」、「台北」、「台 北！」都會對到同一個答案。目前已支援別名精確比對，無聲調拼音比對和錯字容錯（編輯距離 1）還在規劃中。

輸入框有正確處理中文輸入法（注音）：按 Enter 選字時不會送出答案。

#### 稀有度計分

題目上線前，每個答案都有一個預估熱門程度 $\hat{p}_a$。玩家開始作答後，預估值會和實際作答次數混合：

$$p_a = \frac{c_a + k\,\hat{p}_a}{N + k}, \quad k \approx 50$$

$c_a$ 是回答 $a$ 的玩家人數，$N$ 是總作答數。一開始主要看預估值，玩的人越多，就越接近真實數據。分數在作答當下就鎖定。

#### 題目產生流程

做出好的答案清單是這個遊戲最難的部分。每一題都由 [`pipeline/topics/`](pipeline/topics/) 裡的一個 YAML 檔定義，寫明答案的來源（範例見上方英文版）。

[`pipeline/build_question.py`](pipeline/build_question.py) 會：

1. **收集答案**：來源包括 CSV、維基百科表格和導航框、獎項頁面、手動清單。總數會和 `expected_count` 比對，爬蟲壞掉時會直接報錯。
2. **產生別名**：用 LLM 產生綽號、簡稱和常見的不同寫法。
3. **估計熱門程度**：讓 LLM 評估一般台灣玩家想到每個答案的可能性。
4. **輸出 JSON 答案庫**：由我人工審核後匯入 Postgres。

上線後，如果有 3 位以上玩家輸入了某個不在清單中的答案，每晚會交給 LLM 判斷，確認正確的答案經審核後加入清單（規劃中）。

### 技術架構

| 部分 | 工具 |
| --- | --- |
| 網站與 API | Next.js（App Router、Route Handlers）、React、TypeScript、Tailwind CSS |
| 當日遊戲狀態 | Upstash Redis（答案查詢、即時計數、流量限制） |
| 主要資料來源 | Supabase 上的 Postgres，搭配 Drizzle ORM |
| 題目產生流程 | Python、pandas、lxml、Groq LLM API |
| 部署 | Vercel |

### 本機執行

安裝步驟和指令請見上方英文版的 [Running locally](#running-locally)。

### 致謝

遊戲概念來自 [Krillion](https://krillion.io)。本專案的名稱、設計、等級和題目都是自己做的。

答案資料主要來自中文維基百科（CC BY-SA），其他公開來源記錄在各題目的 YAML 檔中。
