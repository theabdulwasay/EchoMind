"""
EchoMind NLP Engine (Enhanced)
--------------------
A hybrid intent-matching engine using TF-IDF vectorization, cosine similarity,
and an optional Google Gemini LLM fallback. It reads intents from a SQLite database
(populated by default from intents.json) and supports real-time training/refreshing.
"""

import json
import os
import random
import re
import time
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

INTENTS_PATH = os.path.join(os.path.dirname(__file__), "intents.json")


class ChatEngine:
    def __init__(self, intents_path: str = INTENTS_PATH):
        self.intents_path = intents_path
        self.initialized = False
        self.patterns = []
        self.pattern_tags = []
        self.tag_to_responses = {}
        self.vectorizer = None
        self.pattern_matrix = None

    def initialize(self, app=None):
        """Initialize engine, fit TF-IDF vectorizer over intents."""
        if self.initialized:
            return
        self.refresh_intents(app)
        self.initialized = True

    def refresh_intents(self, app=None):
        """Reload intents from DB or JSON file and fit the vectorizer."""
        def load():
            db_intents = []
            try:
                # Lazy import models to prevent circular dependency
                from chatbot.models import DbIntent, db
                db_intents = DbIntent.query.all()
                if not db_intents:
                    # Populate database with default intents from intents.json if empty
                    db_intents = self._load_and_populate_defaults(DbIntent, db)
            except Exception as e:
                # Fallback to local JSON if DB is not configured/accessible
                print(f"Database intents loading failed, loading local JSON: {e}")
                self._load_from_json()
                return

            self.patterns = []
            self.pattern_tags = []
            self.tag_to_responses = {}

            for intent in db_intents:
                tag = intent.tag
                patterns = intent.patterns
                responses = intent.responses

                self.tag_to_responses[tag] = responses
                for pattern in patterns:
                    self.patterns.append(self._clean(pattern))
                    self.pattern_tags.append(tag)

            # Fit TF-IDF matrix
            if self.patterns:
                self.vectorizer = TfidfVectorizer()
                self.pattern_matrix = self.vectorizer.fit_transform(self.patterns)
            else:
                self.vectorizer = None
                self.pattern_matrix = None

        if app:
            with app.app_context():
                load()
        else:
            from flask import current_app
            if current_app:
                load()
            else:
                # Standalone CLI mode
                self._load_from_json()

    def _load_and_populate_defaults(self, DbIntentModel, db_session):
        """Load default intents from JSON and write them into the database."""
        with open(self.intents_path, "r", encoding="utf-8") as f:
            data = json.load(f)["intents"]

        db_intents = []
        for item in data:
            existing = DbIntentModel.query.filter_by(tag=item["tag"]).first()
            if not existing:
                intent = DbIntentModel(
                    tag=item["tag"],
                    patterns_json=json.dumps(item.get("patterns", [])),
                    responses_json=json.dumps(item.get("responses", []))
                )
                db_session.session.add(intent)
                db_intents.append(intent)
            else:
                db_intents.append(existing)

        db_session.session.commit()
        return db_intents

    def _load_from_json(self):
        """Fallback to load intents directly from the intents.json file."""
        with open(self.intents_path, "r", encoding="utf-8") as f:
            data = json.load(f)["intents"]
        self.patterns = []
        self.pattern_tags = []
        self.tag_to_responses = {}
        for intent in data:
            tag = intent["tag"]
            self.tag_to_responses[tag] = intent["responses"]
            for pattern in intent["patterns"]:
                self.patterns.append(self._clean(pattern))
                self.pattern_tags.append(tag)

        if self.patterns:
            self.vectorizer = TfidfVectorizer()
            self.pattern_matrix = self.vectorizer.fit_transform(self.patterns)

    @staticmethod
    def _clean(text: str) -> str:
        text = text.lower().strip()
        text = re.sub(r"[^a-z0-9\s']", "", text)
        return text

    def get_response(self, user_input: str, history=None, api_key: str = None) -> dict:
        start_time = time.time()

        if not self.initialized:
            self.initialize()

        cleaned = self._clean(user_input)

        if not cleaned:
            return {
                "response": "Could you type something for me to respond to?",
                "tag": "empty",
                "confidence": 0.0,
                "latency": round(time.time() - start_time, 4)
            }

        best_score = 0.0
        tag = "fallback"

        # TF-IDF Matching
        if self.vectorizer and self.pattern_matrix is not None and self.patterns:
            user_vec = self.vectorizer.transform([cleaned])
            similarities = cosine_similarity(user_vec, self.pattern_matrix)[0]
            if len(similarities) > 0:
                best_idx = similarities.argmax()
                best_score = float(similarities[best_idx])

                threshold = 0.35
                try:
                    from flask import current_app
                    if current_app:
                        threshold = current_app.config.get("CONFIDENCE_THRESHOLD", 0.35)
                except ImportError:
                    pass

                if best_score >= threshold:
                    tag = self.pattern_tags[best_idx]

        # Fetch Response
        if tag != "fallback":
            responses = self.tag_to_responses.get(tag, [])
            response = random.choice(responses) if responses else "I'm not sure how to answer that."
        else:
            # Fallback triggered - check for Gemini
            if not api_key:
                try:
                    from flask import current_app
                    if current_app:
                        api_key = current_app.config.get("GEMINI_API_KEY", "")
                except ImportError:
                    pass

            gemini_response = None
            if api_key:
                gemini_response = self._query_gemini(user_input, history, api_key)

            if gemini_response:
                response = gemini_response
                tag = "llm-fallback"
                best_score = 1.0
            else:
                fallbacks = self.tag_to_responses.get("fallback", [])
                response = random.choice(fallbacks) if fallbacks else "I didn't quite catch that. Could you rephrase?"

        latency = round(time.time() - start_time, 4)
        return {
            "response": response,
            "tag": tag,
            "confidence": round(best_score, 3),
            "latency": latency
        }

    def _query_gemini(self, user_input: str, history: list, api_key: str) -> str:
        """Query Gemini API with dialogue history for intelligent fallback response."""
        try:
            import google.generativeai as genai
            genai.configure(api_key=api_key)
            model = genai.GenerativeModel("gemini-1.5-flash")

            system_instruction = (
                "You are EchoMind, an elegant, modern, and helpful AI chatbot. "
                "A local TF-IDF intent classifier failed to find a high-confidence match for the user's latest query, "
                "so you are acting as the conversational fallback. "
                "Provide a natural, clever, and concise response (1-3 sentences maximum). "
                "Adhere to the context of the conversation history if provided. Never break character."
            )

            prompt_parts = [system_instruction]
            if history:
                prompt_parts.append("\nConversation history context:")
                for msg in history[-6:]:  # past 6 messages
                    role = "User" if msg.get("sender") == "user" else "EchoMind"
                    prompt_parts.append(f"{role}: {msg.get('content')}")

            prompt_parts.append(f"\nUser: {user_input}")
            prompt_parts.append("EchoMind:")

            prompt = "\n".join(prompt_parts)
            response = model.generate_content(prompt)
            if response and response.text:
                return response.text.strip()
        except Exception as e:
            print(f"Gemini Fallback Error: {e}")
        return None


# Manual local test runner
if __name__ == "__main__":
    engine = ChatEngine()
    engine.initialize()
    print("EchoMind engine CLI test — type 'quit' to exit")
    while True:
        text = input("You: ")
        if text.lower() == "quit":
            break
        result = engine.get_response(text)
        print(f"Bot ({result['tag']}, conf={result['confidence']}, latency={result['latency']}s): {result['response']}")
