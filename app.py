import os
import traceback
import logging
import time
from flask import Flask, request, jsonify, render_template

# Configure logging to see errors in the terminal clearly
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============================================================
# 1. FLASK APP CONFIGURATION
# ============================================================
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(
    __name__,
    template_folder=BASE_DIR,
    static_folder=os.path.join(BASE_DIR, "static"),
    static_url_path="/static"
)

# ============================================================
# 2. GEMINI AI SETUP (DIRECT KEY PASTE)
# ============================================================

GEMINI_API_KEY = ""


model = None
ai_available = False

try:
    import google.generativeai as genai
    
    # Check if the user actually pasted a key (length check is a basic validation)
    if GEMINI_API_KEY and "PASTE_YOUR_KEY" not in GEMINI_API_KEY and len(GEMINI_API_KEY) > 10:
        genai.configure(api_key=GEMINI_API_KEY)
        model = genai.GenerativeModel("gemini-pro")
        ai_available = True
        logger.info("✅ Gemini AI successfully connected.")
    else:
        logger.warning("⚠️ No valid Gemini API Key found. Using SIMULATION MODE.")
        
except ImportError:
    logger.error("❌ google-generativeai library not installed. AI features disabled.")
except Exception as e:
    logger.error(f"⚠️ Gemini Initialization Error: {e}")

# ============================================================
# 3. IMPORT PREDICTOR LOGIC
# ============================================================
try:
    from predictor import predict_bloom_risk, generate_lake_scan
    logger.info("✅ Predictor logic loaded successfully.")
except ImportError as e:
    logger.critical(f"❌ CRITICAL: predictor.py not found or broken. {e}")
    # Dummy fallback functions so app doesn't crash
    def predict_bloom_risk(lat, lon): return {"level": "Low", "probability": 0.1, "spectral_index": 0.0}
    def generate_lake_scan(lat, lon): return []

# ============================================================
# 4. HELPER FUNCTIONS
# ============================================================

def get_ai_mitigation(risk_level, ndci, lat, lon):
    """
    Fetches mitigation strategies from Gemini AI or falls back to
    simulation rules if the AI is unavailable.
    """
    # CASE 1: USE REAL AI (If connected and risk is NOT Low)
    if ai_available and model and risk_level != "Low":
        try:
            prompt = f"""
            Act as a senior hydrologist.
            Context: Algal bloom detected at Lat: {lat}, Lon: {lon}.
            Data: Risk Level = {risk_level}, NDCI Index = {ndci}.
            
            Task: Provide a mitigation strategy in exactly this format with pipe separators:
            SHORT_TITLE | ONE_SENTENCE_DESCRIPTION | SHORT_ACTION_VERB
            
            Example:
            Aeration Required | Dissolved oxygen is critically low. | DEPLOY AERATORS
            """
            
            response = model.generate_content(prompt).text.strip()
            parts = [p.strip() for p in response.split("|")]
            
            if len(parts) >= 3:
                return {
                    "title": parts[0],
                    "description": parts[1],
                    "action": parts[2]
                }
        except Exception as e:
            logger.error(f"AI Generation failed: {e}")
            # Fall through to simulation on error

    # CASE 2: SIMULATION MODE (Fallback)
    if risk_level == "Severe":
        return {
            "title": "Critical Hypoxia Risk",
            "description": "Severe algal density detected. Immediate chemical treatment or aeration required.",
            "action": "EMERGENCY AERATION"
        }
    elif risk_level == "Moderate":
        return {
            "title": "Warning: Eutrophication",
            "description": "Elevated nutrient levels detected. Reduce agricultural runoff in adjacent sectors.",
            "action": "SAMPLE WATER"
        }
    else:
        return {
            "title": "Ecosystem Stable",
            "description": "Water quality indices are within optimal parameters. No intervention required.",
            "action": "CONTINUE MONITORING"
        }

# ============================================================
# 5. API ROUTES
# ============================================================

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/health")
def health():
    return jsonify({"status": "online", "ai_active": ai_available}), 200

@app.route("/predict", methods=["POST"])
def predict():
    start_time = time.time()
    try:
        data = request.get_json(force=True)

        if not data or "lat" not in data or "lon" not in data:
            return jsonify({"status": "error", "message": "Invalid Coordinates"}), 400

        lat = float(data["lat"])
        lon = float(data["lon"])

        # 1. Run the scientific model
        result = predict_bloom_risk(lat, lon)
        
        # 2. Extract key metrics
        risk_level = result.get("level", "Unknown")
        probability = result.get("probability", 0.0)
        ndci = result.get("spectral_index", 0.0)

        # 3. Get mitigation strategy (AI or Rule-based)
        mitigation = get_ai_mitigation(risk_level, ndci, lat, lon)

        # 4. Construct response
        response = {
            "status": "success",
            "meta": {
                "latency_ms": round((time.time() - start_time) * 1000, 2),
                "ai_generated": ai_available and risk_level != "Low"
            },
            "prediction": {
                "risk_level": risk_level,
                "probability_percent": round(probability * 100, 1),
                "ndci_estimated": ndci,
                "satellite_metadata": result.get("metadata", {})
            },
            "mitigation": mitigation
        }
        
        return jsonify(response)

    except Exception as e:
        logger.error(traceback.format_exc())
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route("/lakescan", methods=["POST"])
def lakescan():
    try:
        data = request.get_json(force=True)
        lat = float(data.get("lat", 0))
        lon = float(data.get("lon", 0))

        grid = generate_lake_scan(lat, lon)
        
        return jsonify({"status": "success", "grid": grid, "point_count": len(grid)})

    except Exception as e:
        logger.error(f"Heatmap Error: {e}")
        return jsonify({"status": "error", "message": "Heatmap generation failed"}), 500

# ============================================================
# 6. SERVER LAUNCHER
# ============================================================
if __name__ == "__main__":
    print("\n" + "="*50)
    print(" 🚀 ECOSAT SERVER LAUNCHING")
    print(f" 👉 Access at: http://localhost:5000")
    print(f" 🧠 AI Status: {'ONLINE' if ai_available else 'OFFLINE (Simulation Mode)'}")
    print("="*50 + "\n")
    
    app.run(host="0.0.0.0", port=5000, debug=True)