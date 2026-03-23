import os
import traceback
import logging
import time
from flask import Flask, request, jsonify, render_template
from groq import Groq

# ============================================================
# LOGGING CONFIG
# ============================================================

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================================
# 1. FLASK APP CONFIGURATION
# ============================================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    static_folder="static",
    static_url_path="/static"
)


# ============================================================
# 2. GROQ AI SETUP (TEXT ONLY)
# ============================================================

# Load .env file if python-dotenv is available
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

print("DEBUG | GROQ_API_KEY loaded:", bool(GROQ_API_KEY))

client = None
ai_available = False

try:
    if GROQ_API_KEY and len(GROQ_API_KEY) > 10:
        client = Groq(api_key=GROQ_API_KEY)
        ai_available = True
        logger.info("✅ Groq AI successfully connected.")
    else:
        logger.warning("⚠️ No valid Groq API key found. Using SIMULATION MODE.")
except Exception as e:
    logger.error(f"❌ Groq Initialization Error: {e}")

# ============================================================
# 3. IMPORT PREDICTOR LOGIC
# ============================================================

from predictor import predict_bloom_risk, generate_lake_scan

logger.info("✅ Predictor logic loaded successfully.")

# ============================================================
# 4. AI MITIGATION FUNCTION (FINAL FIX)
# ============================================================

def get_ai_mitigation(risk_level, ndci, lat, lon):
    """
    Generates algal-bloom–specific causes and solutions
    for ANY risk level (Low / Moderate / Severe).
    """

    if not ai_available:
        return {
            "title": "AI Offline",
            "description": "AI system unavailable. Please retry.",
            "action": "RETRY"
        }

    try:
        prompt = f"""
You are an environmental scientist specializing in freshwater algal blooms.

A satellite-based algal bloom assessment has been conducted for the location below.

Location:
Latitude: {lat}
Longitude: {lon}

Scientific Indicators:
- Algal Bloom Risk Level: {risk_level}
- NDCI Index: {ndci}

TASK:
Identify the SINGLE most likely cause of algal bloom at this location
based on the indicators provided, and suggest ONE realistic mitigation measure.

RULES (MANDATORY):
- Focus ONLY on algal blooms.
- Do NOT mention floods, rainfall, storms, or disasters.
- Do NOT list multiple causes.
- Do NOT use bullet points, numbering, or markdown.
- Keep the explanation scientifically grounded and concise.

OUTPUT FORMAT (EXACTLY ONE LINE):
TITLE | CAUSE (one clear sentence) | SOLUTION (one clear sentence)
"""


        response = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": "You are a domain expert in freshwater ecology."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            max_tokens=120
        )

        text = response.choices[0].message.content.strip()
        print("✅ GROQ RESPONSE:", text)

        parts = [p.strip() for p in text.split("|")]

        # Preferred structured output
        if len(parts) >= 3:
            return {
                "title": parts[0],
                "description": parts[1],
                "action": parts[2]
            }

        # Guaranteed AI fallback (still AI-generated)
        return {
            "title": "Algal Bloom Assessment",
            "description": text,
            "action": "REVIEW AND MONITOR"
        }

    except Exception as e:
        print("❌ GROQ ERROR:", repr(e))
        return {
            "title": "AI Error",
            "description": "An error occurred while generating algal bloom insights.",
            "action": "CHECK TERMINAL"
        }

# ============================================================
# 5. API ROUTES
# ============================================================

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/health")
def health():
    return jsonify({
        "status": "online",
        "ai_active": ai_available
    }), 200

@app.route("/predict", methods=["POST"])
def predict():
    start_time = time.time()

    try:
        data = request.get_json(force=True)

        if not data or "lat" not in data or "lon" not in data:
            return jsonify({
                "status": "error",
                "message": "Invalid Coordinates"
            }), 400

        lat = float(data["lat"])
        lon = float(data["lon"])

        # 1️⃣ Scientific model
        result = predict_bloom_risk(lat, lon)

        # 2️⃣ AI mitigation (ALWAYS AI)
        mitigation = get_ai_mitigation(
            result["level"],
            result["spectral_index"],
            lat,
            lon
        )

        # 3️⃣ Final response
        response = {
            "status": "success",
            "meta": {
                "latency_ms": round((time.time() - start_time) * 1000, 2),
                "ai_generated": ai_available
            },
            "prediction": {
                "risk_level": result["level"],
                "probability_percent": round(result["probability"] * 100, 1),
                "ndci_estimated": result["spectral_index"],
                "spectral_bands": result.get("spectral_bands", {}),
                "satellite_metadata": result["metadata"]
            },
            "mitigation": mitigation
        }

        return jsonify(response)

    except Exception:
        logger.error(traceback.format_exc())
        return jsonify({
            "status": "error",
            "message": "Prediction failed"
        }), 500

@app.route("/lakescan", methods=["POST"])
def lakescan():
    try:
        data = request.get_json(force=True)
        lat = float(data.get("lat", 0))
        lon = float(data.get("lon", 0))
        radius_deg = data.get("radius_deg", None)

        grid = generate_lake_scan(lat, lon, radius_deg=radius_deg)

        return jsonify({
            "status": "success",
            "grid": grid,
            "point_count": len(grid),
            "adaptive": radius_deg is not None
        })

    except Exception as e:
        logger.error(f"Heatmap Error: {e}")
        return jsonify({
            "status": "error",
            "message": "Heatmap generation failed"
        }), 500

# ============================================================
# 6. SERVER LAUNCHER
# ============================================================
@app.route("/analytics")
def analytics():
    return render_template("analytics.html")

if __name__ == "__main__":
    print("\n" + "=" * 60)
    print(" 🚀 ECOSAT SERVER LAUNCHING")
    print(" 👉 http://localhost:5000")
    print(f" 🧠 AI STATUS: {'ONLINE (GROQ)' if ai_available else 'OFFLINE'}")
    print("=" * 60 + "\n")

    app.run(host="0.0.0.0", port=5000, debug=True)
