# EchoMind — Intent-Matching Conversational Assistant

EchoMind is a full-stack chatbot web application that understands user
messages using **TF-IDF vectorization and cosine similarity**, rather
than brittle keyword or if/else matching. It's built as a portfolio
project to demonstrate practical NLP, backend API design, and clean
frontend UI work in a single, self-contained repo.

## ✨ Features

- **Real NLP intent matching** — user input is vectorized with
  `scikit-learn`'s `TfidfVectorizer` and compared against a bank of
  known intent patterns using cosine similarity, with a confidence
  threshold that falls back gracefully when nothing matches well.
- **Flask REST API** — a clean `/chat` POST endpoint returns the
  matched response, intent tag, and confidence score as JSON, so the
  engine can be reused by any frontend (web, mobile, CLI).
- **Custom chat UI** — a dark, "sonar/echo" themed interface with an
  animated pulse mark, typing indicator, and per-message confidence
  metadata, built with vanilla HTML/CSS/JS (no framework dependency).
- **Extensible intents** — all conversation topics live in a single
  `intents.json` file, so adding new topics means adding patterns and
  responses, not new code.

## 🧠 How it works

1. Every known pattern (e.g. `"hello"`, `"tell me a joke"`) across all
   intents is fitted into a shared TF-IDF vector space at startup.
2. When a user sends a message, it's cleaned and vectorized the same
   way, then compared against every known pattern with cosine
   similarity.
3. The intent tag of the closest matching pattern is selected — if the
   best similarity score is below a confidence threshold (`0.35`), the
   bot returns a fallback response instead of guessing.
4. A random response is chosen from that intent's response pool, so
   replies don't feel robotically repetitive.

This is a lightweight alternative to training a full intent
classifier — it needs no training loop, generalizes reasonably well to
paraphrases, and is easy to extend and reason about, which makes it
a good demonstration piece for interviews and code reviews.

## 📁 Project structure

```
EchoMind/
├── app.py                  # Flask app: routes + API
├── requirements.txt
├── chatbot/
│   ├── engine.py           # TF-IDF + cosine similarity NLP engine
│   └── intents.json        # Intents: patterns + responses
├── templates/
│   └── index.html          # Chat UI markup
└── static/
    ├── css/style.css       # Sonar/echo themed styling
    └── js/script.js        # Frontend chat logic (fetch → /chat)
```

## 🚀 Getting started

```bash
# 1. Clone / unzip the project, then move into it
cd EchoMind

# 2. (Recommended) create a virtual environment
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# 3. Install dependencies
pip install -r requirements.txt

# 4. Run the app
python3 app.py

# 5. Open your browser
# http://127.0.0.1:5000
```

## 🧪 Testing the engine without the web UI

```bash
python3 chatbot/engine.py
```

This drops you into a terminal loop where you can chat directly with
the matching engine — useful for quickly testing new intents.

## 🔌 API reference

**POST** `/chat`

```json
// Request
{ "message": "tell me a joke" }

// Response
{
  "response": "Why do programmers prefer dark mode? Because light attracts bugs.",
  "tag": "joke",
  "confidence": 1.0
}
```

**GET** `/health` — returns `{"status": "ok"}`, useful for uptime checks
or deployment health probes.

## 🛠 Tech stack

| Layer      | Technology                          |
|------------|--------------------------------------|
| Backend    | Python, Flask                        |
| NLP        | scikit-learn (TF-IDF, cosine similarity) |
| Frontend   | HTML, CSS, vanilla JavaScript        |
| Data       | JSON (intents & responses)           |

## 📈 Possible extensions (great "future work" talking points)

- Swap the TF-IDF matcher for sentence embeddings (e.g. `sentence-transformers`) for better semantic matching.
- Add conversation memory / multi-turn context tracking.
- Connect a real weather or knowledge API for the `weather` intent.
- Deploy to Render/Railway/Fly.io and add a live demo link here.
- Add a feedback button so mismatched intents can be logged and used
  to grow the training patterns over time.

## 📄 License

Free to use and adapt for learning and portfolio purposes.
