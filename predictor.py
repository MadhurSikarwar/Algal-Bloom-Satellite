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
# SPECTRAL INDEX CALCULATION
# ------------------------------------------------------------------------------

def calculate_spectral_indices(lat, lon):
    """
    Simulates Sentinel-2 Band 4 (Red, 665nm) and Band 5 (Red Edge 1, 705nm)
    reflectance values, then computes NDCI from them.

    Returns a dict with individual band values and NDCI.
    """
    x = lat * 15.0
    y = lon * 15.0

    # Simulate Band 4 (Red, 665nm) — typical water reflectance: 0.01–0.10
    raw_red = (math.sin(x * 1.2) * math.cos(y * 0.8) + 1.0) / 2.0
    red_665 = 0.01 + (raw_red * 0.09) + random.uniform(-0.005, 0.005)
    red_665 = max(0.005, min(0.12, red_665))

    # Simulate Band 5 (Red Edge 1, 705nm) — typical water reflectance: 0.02–0.12
    raw_re = (math.sin(x * 1.5) * math.cos(y * 1.1) + 1.0) / 2.0
    re_705 = 0.02 + (raw_re * 0.10) + random.uniform(-0.005, 0.005)
    re_705 = max(0.010, min(0.15, re_705))

    # NDCI = (R_705 - R_665) / (R_705 + R_665)
    denominator = re_705 + red_665
    if denominator == 0:
        ndci = 0.0
    else:
        ndci = (re_705 - red_665) / denominator

    ndci = max(-0.2, min(0.8, ndci))

    return {
        "ndci": round(ndci, 4),
        "red_665nm": round(red_665, 5),
        "red_edge_705nm": round(re_705, 5)
    }

# ------------------------------------------------------------------------------
# MAIN PREDICTION FUNCTION
# ------------------------------------------------------------------------------

def predict_bloom_risk(lat, lon):
    metadata = fetch_sentinel2_metadata(lat, lon)
    spectral = calculate_spectral_indices(lat, lon)
    ndci_value = spectral["ndci"]

    k = 12
    x0 = 0.2

    try:
        probability = 1 / (1 + math.exp(-k * (ndci_value - x0)))
    except OverflowError:
        probability = 1.0 if ndci_value > x0 else 0.0

    if probability > 0.75:
        level = "Severe"
    elif probability > 0.45:
        level = "Moderate"
    else:
        level = "Low"

    return {
        "level": level,
        "probability": round(probability, 4),
        "spectral_index": ndci_value,
        "spectral_bands": {
            "band_4_red_665nm": spectral["red_665nm"],
            "band_5_red_edge_705nm": spectral["red_edge_705nm"]
        },
        "metadata": metadata
    }

# ------------------------------------------------------------------------------
# HEATMAP GENERATOR (Circular, centered on lake)
# ------------------------------------------------------------------------------

def generate_lake_scan(center_lat, center_lon, radius_deg=None, **kwargs):
    """
    Generates heatmap points in a circle centered on the water body.

    Args:
        center_lat, center_lon: Center of the circle (lake centroid)
        radius_deg: Radius in degrees. If None, uses a small default.
    """
    points = []
    steps = 25  # Grid resolution per axis

    if not radius_deg or radius_deg <= 0:
        radius_deg = 0.01  # ~1.1 km default

    # Generate grid over the bounding square, filter to circle
    for i in range(steps + 1):
        for j in range(steps + 1):
            # Map grid indices to [-1, 1] range
            nx = (i / steps) * 2 - 1
            ny = (j / steps) * 2 - 1

            # Skip points outside the unit circle
            if nx * nx + ny * ny > 1.0:
                continue

            current_lat = center_lat + nx * radius_deg
            current_lon = center_lon + ny * radius_deg

            spectral = calculate_spectral_indices(current_lat, current_lon)
            local_ndci = spectral["ndci"]
            intensity = (local_ndci + 0.1) / 0.6
            intensity = max(0.0, min(1.0, intensity))

            if intensity > 0.1:
                points.append({
                    "lat": round(current_lat, 5),
                    "lon": round(current_lon, 5),
                    "intensity": round(intensity, 2)
                })

    return points

