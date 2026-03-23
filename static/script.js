/**
 * ============================================================================
 * ECOSAT CLIENT-SIDE CONTROLLER
 * Version: 2.2 (High-Visibility Map Update)
 * Description: Handles Map Interactions, API Communication, and UI State
 * ============================================================================
 */

document.addEventListener("DOMContentLoaded", () => {

    // ========================================================================
    // 1. GLOBAL CONFIGURATION & STATE
    // ========================================================================

    const CONFIG = {
        // Default: Bengaluru (RVCE Area approx)
        initialCoords: [12.9352, 77.6245],
        initialZoom: 13,
        apiEndpoint: "/predict",
        heatmapEndpoint: "/lakescan",
        typingSpeed: 25 // ms per character
    };

    // State Management
    let state = {
        selectedLat: null,
        selectedLon: null,
        isProcessing: false,
        marker: null,
        riskCircle: null,
        heatLayer: null,
        lakeOutline: null,
        heatmapActive: false,
        typingInterval: null
    };

    // DOM Elements Cache
    const UI = {
        analyzeBtn: document.getElementById("analyze-btn"),
        heatmapBtn: document.getElementById("heatmap-btn"),

        // Display Boxes
        latDisplay: document.getElementById("display-lat"),
        lonDisplay: document.getElementById("display-lon"),
        resultBox: document.getElementById("result-box"),
        loader: document.getElementById("loader"),
        dataOutput: document.getElementById("data-output"),

        // Data Fields
        riskBadge: document.getElementById("risk-badge"),
        riskFill: document.getElementById("risk-fill"),
        valNdci: document.getElementById("val-ndci"),
        valConf: document.getElementById("val-conf"),

        // Spectral Band Fields
        valBand4: document.getElementById("val-band4"),
        valBand5: document.getElementById("val-band5"),
        ndciFormulaDisplay: document.getElementById("ndci-formula-display"),

        // Thermal Layer
        thermalProgress: document.getElementById("thermal-progress"),
        thermalFill: document.getElementById("thermal-fill"),
        thermalStatusText: document.getElementById("thermal-status-text"),
        thermalInfo: document.getElementById("thermal-info"),
        thermalPointCount: document.getElementById("thermal-point-count"),

        // AI Section
        aiTitle: document.getElementById("ai-title"),
        aiDesc: document.getElementById("ai-desc"),
        aiAction: document.getElementById("ai-action")
    };

    // ========================================================================
    // 2. MAP INITIALIZATION (WITH LAYER CONTROL)
    // ========================================================================

    // A. Define Base Layers

    // 1. Standard Street Map (Bright Blue Water - Best for spotting lakes)
    const streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap'
    });

    // 2. Satellite Imagery (Esri World Imagery - Professional Look)
    const satelliteLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles © Esri'
    });

    // 3. Hybrid Labels (To see road names on top of satellite)
    const labelsLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles © Esri'
    });

    // Combine Satellite + Labels
    const hybridGroup = L.layerGroup([satelliteLayer, labelsLayer]);

    // B. Initialize Map
    // We default to 'streetLayer' so water is clearly visible as requested
    const map = L.map("map", {
        zoomControl: false,
        layers: [streetLayer]
    }).setView(CONFIG.initialCoords, CONFIG.initialZoom);

    // C. Add Layer Control (Top Right)
    const baseMaps = {
        "Standard Map (Clear Water)": streetLayer,
        "Satellite View (Realism)": hybridGroup
    };

    L.control.layers(baseMaps).addTo(map);

    // D. Add Zoom Control (Bottom Right)
    L.control.zoom({ position: 'bottomright' }).addTo(map);

    // ========================================================================
    // 3. EVENT LISTENERS
    // ========================================================================

    // Map Click Event -> Drop Pin
    map.on("click", (e) => {
        handleMapClick(e.latlng.lat, e.latlng.lng);
    });

    // Analyze Button Click -> Trigger Prediction
    UI.analyzeBtn.addEventListener("click", () => {
        if (!state.selectedLat || state.isProcessing) return;
        fetchPrediction();
    });

    // Heatmap Button Click -> Trigger Lake Scan
    UI.heatmapBtn.addEventListener("click", () => {
        if (!state.selectedLat || state.isProcessing) return;
        fetchHeatmap();
    });

    // ========================================================================
    // 4. CORE LOGIC FUNCTIONS
    // ========================================================================

    /**
     * Handles user clicking on the map.
     */
    function handleMapClick(lat, lon) {
        if (state.isProcessing) return;

        // Update State
        state.selectedLat = lat;
        state.selectedLon = lon;

        // Update UI Text
        UI.latDisplay.innerText = lat.toFixed(5);
        UI.lonDisplay.innerText = lon.toFixed(5);

        // Reset Dashboard
        resetDashboard();
        UI.analyzeBtn.disabled = false;
        UI.analyzeBtn.innerText = "RUN SATELLITE ANALYSIS";
        UI.analyzeBtn.style.background = ""; // Reset gradient

        // Remove Old Layers
        if (state.marker) map.removeLayer(state.marker);
        if (state.riskCircle) map.removeLayer(state.riskCircle);
        if (state.heatLayer) map.removeLayer(state.heatLayer);
        if (state.lakeOutline) { map.removeLayer(state.lakeOutline); state.lakeOutline = null; }

        // Add New Marker (High Visibility Red Pin)
        const customIcon = L.divIcon({
            className: 'custom-pin',
            html: `<div style="
                background-color: #ff003c; 
                width: 16px; 
                height: 16px; 
                border: 2px solid white;
                border-radius: 50%; 
                box-shadow: 0 0 10px rgba(0,0,0,0.5);">
            </div>`,
            iconSize: [16, 16],
            iconAnchor: [8, 8]
        });

        state.marker = L.marker([lat, lon], { icon: customIcon }).addTo(map);

        // Pan Map slightly to center the pin
        map.panTo([lat, lon]);
    }

    /**
     * Resets the result dashboard to hidden/empty state.
     */
    function resetDashboard() {
        UI.resultBox.classList.add("hidden");
        UI.loader.classList.add("hidden");
        UI.dataOutput.classList.add("hidden");
        UI.heatmapBtn.disabled = false;
        UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-layer-group"></i> Load Thermal Layer';
        UI.heatmapBtn.style.borderColor = '';
        UI.heatmapBtn.style.color = '';
        UI.heatmapBtn.classList.remove('thermal-active');
        UI.thermalProgress.classList.add("hidden");
        UI.thermalInfo.classList.add("hidden");
        state.heatmapActive = false;

        if (state.typingInterval) clearInterval(state.typingInterval);
    }

    /**
     * Fetches prediction data from the Python Backend.
     */
    async function fetchPrediction() {
        state.isProcessing = true;
        UI.analyzeBtn.disabled = true;
        UI.analyzeBtn.innerText = "SATELLITE UPLINK ACTIVE...";

        UI.resultBox.classList.remove("hidden");
        UI.loader.classList.remove("hidden");
        UI.dataOutput.classList.add("hidden");

        try {
            const response = await fetch(CONFIG.apiEndpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    lat: state.selectedLat,
                    lon: state.selectedLon
                })
            });

            const data = await response.json();

            if (data.status !== "success") throw new Error(data.message || "API Error");

            UI.analyzeBtn.innerText = "PROCESSING SPECTRAL DATA...";

            setTimeout(() => {
                renderResults(data);
                state.isProcessing = false;
                UI.analyzeBtn.innerText = "ANALYSIS COMPLETE";
                UI.analyzeBtn.style.background = "#2ea44f";
            }, 1000);

        } catch (error) {
            console.error("Prediction Error:", error);
            UI.loader.innerHTML = `<span style="color:var(--status-crit)">Error: ${error.message}</span>`;
            state.isProcessing = false;
            UI.analyzeBtn.disabled = false;
            UI.analyzeBtn.innerText = "RETRY CONNECTION";
        }
    }

    /**
     * Renders the JSON data into the DOM.
     */
    function renderResults(data) {
        UI.loader.classList.add("hidden");
        UI.dataOutput.classList.remove("hidden");

        const pred = data.prediction;
        const mit = data.mitigation;

        // 1. Update Numeric Data
        UI.riskBadge.innerText = pred.risk_level;
        UI.valNdci.innerText = pred.ndci_estimated.toFixed(3);
        UI.valConf.innerText = pred.probability_percent + "%";

        // 2. Color Coding
        let color = "#00ff9d"; // Low
        if (pred.risk_level === "Moderate") color = "#ffbf00";
        if (pred.risk_level === "Severe") color = "#ff003c";

        UI.riskBadge.style.color = color;
        UI.riskBadge.style.textShadow = `0 0 15px ${color}`;

        // Animate Progress Bar
        UI.riskFill.style.width = "0%";
        UI.riskFill.style.backgroundColor = color;
        setTimeout(() => {
            UI.riskFill.style.width = `${pred.probability_percent}%`;
        }, 100);

        // 3. Spectral Band Values
        if (pred.spectral_bands) {
            const b4 = pred.spectral_bands.band_4_red_665nm;
            const b5 = pred.spectral_bands.band_5_red_edge_705nm;

            UI.valBand4.innerText = b4 !== undefined ? b4.toFixed(5) : '--';
            UI.valBand5.innerText = b5 !== undefined ? b5.toFixed(5) : '--';

            // Live NDCI formula with actual values
            if (b4 !== undefined && b5 !== undefined) {
                const ndciVal = pred.ndci_estimated.toFixed(4);
                UI.ndciFormulaDisplay.innerHTML =
                    `NDCI = (<span class="val-highlight re">${b5.toFixed(5)}</span> − <span class="val-highlight red">${b4.toFixed(5)}</span>) / (<span class="val-highlight re">${b5.toFixed(5)}</span> + <span class="val-highlight red">${b4.toFixed(5)}</span>) = <span class="val-result">${ndciVal}</span>`;
            }
        }

        // 4. Add Map Visuals (Pulse Circle)
        if (pred.risk_level !== "Low") {
            state.riskCircle = L.circle([state.selectedLat, state.selectedLon], {
                color: color,
                fillColor: color,
                fillOpacity: 0.2,
                radius: 400,
                className: 'pulse-animation'
            }).addTo(map);

            map.flyTo([state.selectedLat, state.selectedLon], 14, {
                animate: true,
                duration: 1.5
            });
        }

        // 5. Update AI Section
        UI.aiTitle.innerText = `// ${mit.title.toUpperCase()}`;
        UI.aiAction.innerText = mit.action;
        UI.aiAction.style.backgroundColor = color;

        typeWriterEffect(UI.aiDesc, mit.description);
    }

    /**
     * Queries Overpass API for the nearest water body polygon.
     * Returns { bounds, polygon, name } or null if nothing found.
     */
    async function detectWaterBody(lat, lon) {
        const radius = 500; // Search radius in meters
        const query = `
            [out:json][timeout:10];
            (
                way["natural"="water"](around:${radius},${lat},${lon});
                relation["natural"="water"](around:${radius},${lat},${lon});
                way["water"](around:${radius},${lat},${lon});
                relation["water"](around:${radius},${lat},${lon});
                way["landuse"="reservoir"](around:${radius},${lat},${lon});
            );
            out body geom;
        `;

        try {
            const response = await fetch('https://overpass-api.de/api/interpreter', {
                method: 'POST',
                body: 'data=' + encodeURIComponent(query)
            });
            const data = await response.json();

            if (!data.elements || data.elements.length === 0) return null;

            // Pick the element with the most geometry points (likely the actual lake)
            let best = null;
            let bestSize = 0;

            for (const el of data.elements) {
                let coords = [];
                if (el.type === 'way' && el.geometry) {
                    coords = el.geometry.map(p => [p.lat, p.lon]);
                } else if (el.type === 'relation' && el.members) {
                    // For relations, combine outer way geometries
                    for (const member of el.members) {
                        if (member.role === 'outer' && member.geometry) {
                            coords.push(...member.geometry.map(p => [p.lat, p.lon]));
                        }
                    }
                }
                if (coords.length > bestSize) {
                    bestSize = coords.length;
                    best = {
                        polygon: coords,
                        name: el.tags?.name || 'Water Body',
                        bounds: {
                            min_lat: Math.min(...coords.map(c => c[0])),
                            max_lat: Math.max(...coords.map(c => c[0])),
                            min_lon: Math.min(...coords.map(c => c[1])),
                            max_lon: Math.max(...coords.map(c => c[1]))
                        }
                    };
                }
            }

            return best;
        } catch (err) {
            console.warn('Overpass API failed, falling back to default grid:', err);
            return null;
        }
    }

    /**
     * Fetches Heatmap Data — circular, centered on detected water body
     */
    async function fetchHeatmap() {
        // Toggle off if already active
        if (state.heatmapActive && state.heatLayer) {
            map.removeLayer(state.heatLayer);
            state.heatLayer = null;
            if (state.lakeOutline) {
                map.removeLayer(state.lakeOutline);
                state.lakeOutline = null;
            }
            state.heatmapActive = false;
            UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-layer-group"></i> Load Thermal Layer';
            UI.heatmapBtn.style.borderColor = '';
            UI.heatmapBtn.style.color = '';
            UI.heatmapBtn.classList.remove('thermal-active');
            UI.thermalInfo.classList.add('hidden');
            return;
        }

        UI.heatmapBtn.disabled = true;
        UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-satellite-dish fa-spin"></i> Scanning Region...';

        // Show progress bar
        UI.thermalProgress.classList.remove('hidden');
        UI.thermalInfo.classList.add('hidden');
        UI.thermalFill.style.width = '0%';
        UI.thermalStatusText.innerText = 'Detecting water body...';

        // Phase 1: Detect water body via Overpass API
        UI.thermalFill.style.width = '10%';
        const waterBody = await detectWaterBody(state.selectedLat, state.selectedLon);

        let requestBody = {
            lat: state.selectedLat,
            lon: state.selectedLon
        };
        let scanLabel = 'default area';
        let radiusMeters = 600; // default ~600m

        if (waterBody) {
            UI.thermalFill.style.width = '25%';
            UI.thermalStatusText.innerText = `Detected: ${waterBody.name}`;

            // Compute centroid of the polygon
            const lats = waterBody.polygon.map(c => c[0]);
            const lons = waterBody.polygon.map(c => c[1]);
            const centroidLat = lats.reduce((a, b) => a + b, 0) / lats.length;
            const centroidLon = lons.reduce((a, b) => a + b, 0) / lons.length;

            // Compute radius as half the max extent
            const latSpan = Math.max(...lats) - Math.min(...lats);
            const lonSpan = Math.max(...lons) - Math.min(...lons);
            const radiusDeg = Math.max(latSpan, lonSpan) / 2;

            // Convert degrees to approximate meters for the circle visual
            radiusMeters = Math.round(radiusDeg * 111320);

            requestBody.lat = centroidLat;
            requestBody.lon = centroidLon;
            requestBody.radius_deg = radiusDeg;
            scanLabel = waterBody.name;
        } else {
            UI.thermalFill.style.width = '25%';
            UI.thermalStatusText.innerText = 'No water body found — using default area';
        }

        // Phase 2: Progress simulation for backend call
        const phases = [
            { pct: 40, text: 'Processing spectral bands...' },
            { pct: 60, text: 'Computing circular NDCI grid...' },
            { pct: 80, text: 'Generating thermal overlay...' },
            { pct: 90, text: 'Rendering heatmap layer...' }
        ];

        let phaseIdx = 0;
        const progressInterval = setInterval(() => {
            if (phaseIdx < phases.length) {
                UI.thermalFill.style.width = phases[phaseIdx].pct + '%';
                UI.thermalStatusText.innerText = phases[phaseIdx].text;
                phaseIdx++;
            }
        }, 400);

        try {
            const response = await fetch(CONFIG.heatmapEndpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestBody)
            });

            const data = await response.json();
            clearInterval(progressInterval);

            if (data.status === "success") {
                // Complete progress
                UI.thermalFill.style.width = '100%';
                UI.thermalStatusText.innerText = 'Scan complete!';

                const heatPoints = data.grid.map(p => [p.lat, p.lon, p.intensity]);

                if (state.heatLayer) map.removeLayer(state.heatLayer);
                if (state.lakeOutline) map.removeLayer(state.lakeOutline);

                state.heatLayer = L.heatLayer(heatPoints, {
                    radius: waterBody ? 20 : 30,
                    blur: waterBody ? 15 : 20,
                    maxZoom: 17,
                    max: 1.0,
                    gradient: {
                        0.2: 'blue',
                        0.4: 'cyan',
                        0.6: 'lime',
                        0.8: 'yellow',
                        1.0: 'red'
                    }
                }).addTo(map);

                // Draw circular lake outline
                const circleLat = requestBody.lat;
                const circleLon = requestBody.lon;
                state.lakeOutline = L.circle([circleLat, circleLon], {
                    radius: radiusMeters,
                    color: '#00f2ff',
                    weight: 2,
                    opacity: 0.6,
                    fillOpacity: 0.03,
                    dashArray: '8, 6',
                    className: 'lake-outline'
                }).addTo(map);

                // Fit map to the circle bounds
                map.fitBounds(state.lakeOutline.getBounds(), { padding: [40, 40] });

                state.heatmapActive = true;

                // Transition UI after brief delay
                setTimeout(() => {
                    UI.thermalProgress.classList.add('hidden');
                    UI.thermalInfo.classList.remove('hidden');
                    const modeLabel = data.adaptive ? `🎯 ${scanLabel}` : `📐 ${scanLabel}`;
                    UI.thermalPointCount.innerText = `${data.point_count} points · ${modeLabel}`;

                    UI.heatmapBtn.disabled = false;
                    UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-eye-slash"></i> Remove Thermal Layer';
                    UI.heatmapBtn.style.borderColor = "var(--primary-cyan)";
                    UI.heatmapBtn.style.color = "var(--primary-cyan)";
                    UI.heatmapBtn.classList.add('thermal-active');
                }, 600);
            }

        } catch (error) {
            clearInterval(progressInterval);
            console.error("Heatmap Failed", error);
            UI.thermalProgress.classList.add('hidden');
            UI.heatmapBtn.disabled = false;
            UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Scan Failed — Retry';
            UI.heatmapBtn.style.borderColor = 'var(--status-crit)';
            UI.heatmapBtn.style.color = 'var(--status-crit)';
        }
    }

    /**
     * Utility: Typewriter Effect
     */
    function typeWriterEffect(element, text) {
        element.innerHTML = "";
        let i = 0;
        if (state.typingInterval) clearInterval(state.typingInterval);

        state.typingInterval = setInterval(() => {
            if (i < text.length) {
                element.innerHTML += text.charAt(i);
                i++;
                element.scrollTop = element.scrollHeight;
            } else {
                clearInterval(state.typingInterval);
            }
        }, CONFIG.typingSpeed);
    }
});