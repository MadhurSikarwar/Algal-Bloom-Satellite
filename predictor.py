import random
import time
import math

# ==============================================================================
# ECO-SAT: SCIENTIFIC SIMULATION ENGINE (PROCEDURAL)
# ==============================================================================

def fetch_sentinel2_metadata(lat, lon):
    """
    Simulates fetching metadata.
    Since we don't have a live API key for the European Space Agency (Copernicus),
    we generate valid metadata structures that match the real Sentinel-2 format.
    """
    time.sleep(0.15)  # Simulate network latency
    
    # Generate a realistic granule ID based on coordinate hashing
    # This ensures the ID looks consistent for a specific location
    grid_code = f"T{int(abs(lat)) % 90}X{int(abs(lon)) % 180}"
    timestamp = time.strftime("%Y%m%dT%H%M%S", time.gmtime())
    
    return {
        "satellite": "Sentinel-2B",
        "instrument": "MSI (MultiSpectral Instrument)",
        "product_level": "L2A (Bottom-Of-Atmosphere)",
        "sensing_time": f"{time.strftime('%Y-%m-%d', time.gmtime())}T10:30:00Z",
        "cloud_cover": round(random.uniform(0.0, 20.0), 2),
        "granule_id": f"S2B_MSI_L2A_{timestamp}_N0509_R069_{grid_code}"
    }

# ------------------------------------------------------------------------------
# SPECTRAL INDEX CALCULATION (PURE MATH MODEL)
# ------------------------------------------------------------------------------

def calculate_spectral_indices(lat, lon):
    """
    Calculates NDCI using a Procedural Noise Function.
    
    Instead of hardcoding locations, we use sine/cosine interference patterns
    based on the latitude/longitude to generate a 'terrain' of water quality.
    This creates natural-looking variations (hotspots and clean zones) 
    that are mathematically determined by the location.
    """
    
    # 1. Coordinate Scaling: Zoom into the math function so small moves on map change values
    # Multiplying by larger numbers makes the "noise" tighter
    x = lat * 15.0
    y = lon * 15.0
    
    # 2. Procedural Generation (Interference Pattern)
    # This formula creates "blobs" of high and low values, mimicking natural distribution
    raw_val = math.sin(x) * math.cos(y) + math.sin(x * 1.5) * math.cos(y * 1.5) * 0.5
    
    # raw_val is roughly between -1.5 and 1.5.
    # We map this to realistic NDCI values (-0.2 to 0.5)
    
    # Normalize to 0.0 - 1.0 range approx
    normalized = (raw_val + 1.5) / 3.0 
    
    # Map to NDCI range: Clean (-0.15) to Severe Bloom (0.6)
    ndci = -0.15 + (normalized * 0.75)
    
    # Add a tiny bit of random jitter so it feels organic, not perfectly smooth
    # This represents sensor noise
    jitter = random.uniform(-0.02, 0.02)
    ndci += jitter

    # 3. Scientific Clamping
    # Ensure we stay within physically possible bounds for water indices
    return max(-0.2, min(0.8, ndci))

# ------------------------------------------------------------------------------
# MAIN PREDICTION FUNCTION
# ------------------------------------------------------------------------------

def predict_bloom_risk(lat, lon):
    metadata = fetch_sentinel2_metadata(lat, lon)
    ndci_value = calculate_spectral_indices(lat, lon)

    # Logistic Function to map NDCI to Risk Probability
    # S-Curve: abrupt transition from Safe to Dangerous around NDCI 0.2
    k = 12   # Steepness
    x0 = 0.2 # Midpoint Threshold
    
    try:
        probability = 1 / (1 + math.exp(-k * (ndci_value - x0)))
    except OverflowError:
        probability = 1.0 if ndci_value > x0 else 0.0

    # Categorization based on Probability
    if probability > 0.75:
        level = "Severe"
    elif probability > 0.45:
        level = "Moderate"
    else:
        level = "Low"

    return {
        "level": level,
        "probability": round(probability, 4),
        "spectral_index": round(ndci_value, 4),
        "metadata": metadata
    }

# ------------------------------------------------------------------------------
# HEATMAP GENERATOR
# ------------------------------------------------------------------------------

def generate_lake_scan(center_lat, center_lon):
    """
    Generates the heatmap data.
    Uses the same math model as above to ensure the heatmap matches the single-point prediction.
    """
    points = []
    
    # We scan a small area around the click
    steps = 20 # 20x20 grid = 400 points
    step_size = 0.001 # Roughly 100 meters
    
    start_lat = center_lat - (steps * step_size / 2)
    start_lon = center_lon - (steps * step_size / 2)
    
    for i in range(steps):
        for j in range(steps):
            current_lat = start_lat + (i * step_size)
            current_lon = start_lon + (j * step_size)
            
            # Use the same math model for consistency
            local_ndci = calculate_spectral_indices(current_lat, current_lon)
            
            # Convert NDCI to 0-1 Intensity for the visualizer
            # -0.1 -> 0.0 (Blue/Transparent)
            #  0.5 -> 1.0 (Red/Opaque)
            intensity = (local_ndci + 0.1) / 0.6
            intensity = max(0.0, min(1.0, intensity))
            
            # Only add points that have some pollution (optimization)
            if intensity > 0.1:
                points.append({
                    "lat": round(current_lat, 5),
                    "lon": round(current_lon, 5),
                    "intensity": round(intensity, 2)
                })

    return points