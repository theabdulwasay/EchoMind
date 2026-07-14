import os
from dotenv import load_dotenv

# Load environment variables from .env file if it exists
load_dotenv()

BASE_DIR = os.path.abspath(os.path.dirname(__file__))

class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "echomind-secure-dev-key-13579")
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", 
        f"sqlite:///{os.path.join(BASE_DIR, 'echomind.db')}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # NLP Engine config
    CONFIDENCE_THRESHOLD = float(os.environ.get("CONFIDENCE_THRESHOLD", 0.35))
    
    # Optional Gemini Fallback config
    GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
