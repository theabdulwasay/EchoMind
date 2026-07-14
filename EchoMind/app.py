"""
EchoMind — Flask Backend (Enhanced)
-------------------------
Serves the chat UI and admin dashboard, manages chat sessions, stores telemetry,
exposes APIs for intents CRUD operations, analytics, and handles hybrid NLP engine queries.
"""

import time
from datetime import datetime, timedelta
from flask import Flask, render_template, request, jsonify
from config import Config
from chatbot.models import db, DbIntent, Session, Message
from chatbot.engine import ChatEngine
from sqlalchemy import func

app = Flask(__name__)
app.config.from_object(Config)

# Initialize database and hybrid NLP engine
db.init_app(app)
engine = ChatEngine()

with app.app_context():
    db.create_all()
    # Initialize the engine (populates database defaults if empty, loads intents, fits TF-IDF)
    engine.initialize(app)


# --- HTML Route Handlers ---

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/admin")
def admin():
    return render_template("admin.html")


# --- Chat API Endpoint ---

@app.route("/chat", methods=["POST"])
def chat():
    payload = request.get_json(silent=True) or {}
    user_message = payload.get("message", "").strip()
    session_id = payload.get("session_id", "").strip()
    user_gemini_key = payload.get("gemini_api_key", "").strip() or None

    if not user_message:
        return jsonify({"error": "message field is required"}), 400

    # Retrieve or create session
    chat_session = None
    if session_id:
        chat_session = Session.query.get(session_id)
    
    if not chat_session:
        chat_session = Session(title=user_message[:25] + ("..." if len(user_message) > 25 else ""))
        db.session.add(chat_session)
        db.session.commit()
        session_id = chat_session.id

    # Retrieve session message history for context
    session_messages = Message.query.filter_by(session_id=session_id).order_by(Message.created_at.asc()).all()
    history = [msg.to_dict() for msg in session_messages]

    # Save User Message to database
    user_msg_db = Message(
        session_id=session_id,
        sender="user",
        content=user_message,
        created_at=datetime.utcnow()
    )
    db.session.add(user_msg_db)
    db.session.commit()

    # Process message through matching engine
    engine_result = engine.get_response(user_message, history=history, api_key=user_gemini_key)

    # Save Bot Message to database
    bot_msg_db = Message(
        session_id=session_id,
        sender="bot",
        content=engine_result["response"],
        tag=engine_result["tag"],
        confidence=engine_result["confidence"],
        latency=engine_result["latency"],
        created_at=datetime.utcnow()
    )
    db.session.add(bot_msg_db)
    db.session.commit()

    # If this is the first exchange, auto-rename session title based on user's first query
    if len(session_messages) == 0:
        chat_session.title = user_message[:30] + ("..." if len(user_message) > 30 else "")
        db.session.commit()

    return jsonify({
        "message_id": bot_msg_db.id,
        "response": engine_result["response"],
        "tag": engine_result["tag"],
        "confidence": engine_result["confidence"],
        "latency": engine_result["latency"],
        "session_id": session_id,
        "session_title": chat_session.title
    })


# --- Sessions API Endpoints ---

@app.route("/api/sessions", methods=["GET"])
def get_sessions():
    sessions = Session.query.order_by(Session.created_at.desc()).all()
    return jsonify([s.to_dict() for s in sessions])


@app.route("/api/sessions", methods=["POST"])
def create_session():
    payload = request.get_json(silent=True) or {}
    title = payload.get("title", "New Chat").strip()
    chat_session = Session(title=title)
    db.session.add(chat_session)
    db.session.commit()
    return jsonify(chat_session.to_dict()), 210


@app.route("/api/sessions/<id>", methods=["PUT"])
def rename_session(id):
    chat_session = Session.query.get_or_404(id)
    payload = request.get_json(silent=True) or {}
    title = payload.get("title", "").strip()
    if not title:
        return jsonify({"error": "title is required"}), 400
    chat_session.title = title
    db.session.commit()
    return jsonify(chat_session.to_dict())


@app.route("/api/sessions/<id>", methods=["DELETE"])
def delete_session(id):
    chat_session = Session.query.get_or_404(id)
    db.session.delete(chat_session)
    db.session.commit()
    return jsonify({"success": True})


@app.route("/api/sessions/<id>/messages", methods=["GET"])
def get_session_messages(id):
    Session.query.get_or_404(id)  # Validate session exists
    messages = Message.query.filter_by(session_id=id).order_by(Message.created_at.asc()).all()
    return jsonify([m.to_dict() for m in messages])


# --- Feedback API Endpoint ---

@app.route("/api/feedback", methods=["POST"])
def submit_feedback():
    payload = request.get_json(silent=True) or {}
    message_id = payload.get("message_id")
    rating = payload.get("rating")  # 1 for up, -1 for down
    text = payload.get("text", "").strip()

    if message_id is None or rating not in [1, -1]:
        return jsonify({"error": "message_id and valid rating (1 or -1) are required"}), 400

    msg = Message.query.get_or_404(message_id)
    msg.feedback_rating = rating
    if text:
        msg.feedback_text = text
    db.session.commit()

    return jsonify({"success": True})


# --- Intents CRUD API Endpoints (Admin Dashboard) ---

@app.route("/api/intents", methods=["GET"])
def get_intents():
    intents = DbIntent.query.order_by(DbIntent.tag.asc()).all()
    return jsonify([i.to_dict() for i in intents])


@app.route("/api/intents", methods=["POST"])
def create_intent():
    payload = request.get_json(silent=True) or {}
    tag = payload.get("tag", "").strip()
    patterns = payload.get("patterns", [])
    responses = payload.get("responses", [])

    if not tag or not isinstance(patterns, list) or not isinstance(responses, list):
        return jsonify({"error": "tag, patterns (list), and responses (list) are required"}), 400

    # Ensure tag is unique
    if DbIntent.query.filter_by(tag=tag).first():
        return jsonify({"error": f"Intent with tag '{tag}' already exists"}), 400

    intent = DbIntent(tag=tag)
    intent.patterns = patterns
    intent.responses = responses

    db.session.add(intent)
    db.session.commit()

    # Retrain/reload the matching engine dynamically
    engine.refresh_intents(app)

    return jsonify(intent.to_dict()), 201


@app.route("/api/intents/<int:id>", methods=["PUT"])
def update_intent(id):
    intent = DbIntent.query.get_or_404(id)
    payload = request.get_json(silent=True) or {}
    
    tag = payload.get("tag", "").strip()
    patterns = payload.get("patterns")
    responses = payload.get("responses")

    if tag:
        # If tag is changed, check uniqueness
        existing = DbIntent.query.filter_by(tag=tag).first()
        if existing and existing.id != id:
            return jsonify({"error": f"Intent with tag '{tag}' already exists"}), 400
        intent.tag = tag

    if isinstance(patterns, list):
        intent.patterns = patterns
    if isinstance(responses, list):
        intent.responses = responses

    db.session.commit()

    # Retrain/reload the matching engine dynamically
    engine.refresh_intents(app)

    return jsonify(intent.to_dict())


@app.route("/api/intents/<int:id>", methods=["DELETE"])
def delete_intent(id):
    intent = DbIntent.query.get_or_404(id)
    db.session.delete(intent)
    db.session.commit()

    # Retrain/reload the matching engine dynamically
    engine.refresh_intents(app)

    return jsonify({"success": True})


# --- Analytics API Endpoint (Admin Dashboard) ---

@app.route("/api/analytics", methods=["GET"])
def get_analytics():
    # 1. Message Telemetry
    total_messages = Message.query.count()
    user_msg_count = Message.query.filter_by(sender="user").count()
    bot_msg_count = Message.query.filter_by(sender="bot").count()

    # 2. Average Latency & Confidence
    avg_latency = db.session.query(func.avg(Message.latency)).filter(Message.sender == "bot").scalar() or 0.0
    avg_confidence = db.session.query(func.avg(Message.confidence)).filter(
        Message.sender == "bot", 
        Message.tag != "fallback",
        Message.tag != "llm-fallback"
    ).scalar() or 0.0

    # 3. Fallback Rates
    fallback_count = Message.query.filter(
        Message.sender == "bot", 
        Message.tag.in_(["fallback", "llm-fallback"])
    ).count()
    fallback_rate = (fallback_count / bot_msg_count) if bot_msg_count > 0 else 0.0

    llm_fallback_count = Message.query.filter(Message.sender == "bot", Message.tag == "llm-fallback").count()
    local_fallback_count = Message.query.filter(Message.sender == "bot", Message.tag == "fallback").count()

    # 4. User Feedback Metrics
    thumbs_up = Message.query.filter_by(sender="bot", feedback_rating=1).count()
    thumbs_down = Message.query.filter_by(sender="bot", feedback_rating=-1).count()

    # 5. Intent triggers distribution (Top 10)
    trigger_counts = db.session.query(
        Message.tag, func.count(Message.id)
    ).filter(Message.sender == "bot").group_by(Message.tag).order_by(func.count(Message.id).desc()).all()
    
    intent_distribution = [{"tag": tag, "count": count} for tag, count in trigger_counts if tag]

    # 6. Daily volume (Last 7 days)
    seven_days_ago = datetime.utcnow() - timedelta(days=7)
    daily_volume_data = db.session.query(
        func.date(Message.created_at), func.count(Message.id)
    ).group_by(func.date(Message.created_at)).filter(Message.created_at >= seven_days_ago).all()
    
    daily_volume = [{"date": date_str, "count": count} for date_str, count in daily_volume_data]

    # 7. Unresolved/Fallback queries (recent 15 user messages triggering fallback)
    fallback_messages = db.session.query(
        Message.id, Message.content, Message.created_at, Message.tag
    ).filter(
        Message.sender == "bot",
        Message.tag.in_(["fallback", "llm-fallback"])
    ).order_by(Message.created_at.desc()).limit(15).all()

    unresolved_queries = []
    for msg_id, content, created_at, tag in fallback_messages:
        # Find the user query that preceded this fallback response
        user_query = Message.query.filter(
            Message.session_id == Message.query.get(msg_id).session_id,
            Message.sender == "user",
            Message.created_at < created_at
        ).order_by(Message.created_at.desc()).first()

        unresolved_queries.append({
            "query": user_query.content if user_query else "Unknown query",
            "handled_by": "Gemini LLM" if tag == "llm-fallback" else "Local Fallback",
            "timestamp": created_at.isoformat()
        })

    return jsonify({
        "total_messages": total_messages,
        "user_messages": user_msg_count,
        "bot_messages": bot_msg_count,
        "avg_latency": round(avg_latency, 4),
        "avg_confidence": round(avg_confidence, 3),
        "fallback_rate": round(fallback_rate, 3),
        "fallback_counts": {
            "total": fallback_count,
            "local": local_fallback_count,
            "llm": llm_fallback_count
        },
        "feedback": {
            "thumbs_up": thumbs_up,
            "thumbs_down": thumbs_down
        },
        "intent_distribution": intent_distribution,
        "daily_volume": daily_volume,
        "unresolved_queries": unresolved_queries
    })


@app.route("/health")
def health():
    return jsonify({"status": "ok", "intents_count": DbIntent.query.count()})


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)
