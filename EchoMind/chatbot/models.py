from datetime import datetime
import json
import uuid
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

class DbIntent(db.Model):
    __tablename__ = 'db_intents'
    
    id = db.Column(db.Integer, primary_key=True)
    tag = db.Column(db.String(50), unique=True, nullable=False)
    patterns_json = db.Column(db.Text, nullable=False, default="[]")
    responses_json = db.Column(db.Text, nullable=False, default="[]")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    @property
    def patterns(self):
        try:
            return json.loads(self.patterns_json)
        except Exception:
            return []
            
    @patterns.setter
    def patterns(self, value):
        self.patterns_json = json.dumps(value)
        
    @property
    def responses(self):
        try:
            return json.loads(self.responses_json)
        except Exception:
            return []
            
    @responses.setter
    def responses(self, value):
        self.responses_json = json.dumps(value)

    def to_dict(self):
        return {
            "id": self.id,
            "tag": self.tag,
            "patterns": self.patterns,
            "responses": self.responses,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }


class Session(db.Model):
    __tablename__ = 'sessions'
    
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = db.Column(db.String(100), nullable=False, default="New Chat")
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    messages = db.relationship('Message', backref='session', lazy=True, cascade="all, delete-orphan")

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }


class Message(db.Model):
    __tablename__ = 'messages'
    
    id = db.Column(db.Integer, primary_key=True)
    session_id = db.Column(db.String(36), db.ForeignKey('sessions.id', ondelete="CASCADE"), nullable=False)
    sender = db.Column(db.String(10), nullable=False)  # 'user' or 'bot'
    content = db.Column(db.Text, nullable=False)
    tag = db.Column(db.String(50), nullable=True)       # e.g. 'greeting', 'fallback', 'llm'
    confidence = db.Column(db.Float, nullable=True)     # Match confidence
    feedback_rating = db.Column(db.Integer, nullable=True)  # 1 = thumbs up, -1 = thumbs down
    feedback_text = db.Column(db.Text, nullable=True)
    latency = db.Column(db.Float, nullable=True)         # engine execution time in seconds
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "session_id": self.session_id,
            "sender": self.sender,
            "content": self.content,
            "tag": self.tag,
            "confidence": self.confidence,
            "feedback_rating": self.feedback_rating,
            "feedback_text": self.feedback_text,
            "latency": self.latency,
            "created_at": self.created_at.isoformat() if self.created_at else None
        }
