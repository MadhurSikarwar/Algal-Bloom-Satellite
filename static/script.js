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

        // 3. Add Map Visuals (Pulse Circle)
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

        // 4. Update AI Section
        UI.aiTitle.innerText = `// ${mit.title.toUpperCase()}`;
        UI.aiAction.innerText = mit.action;
        UI.aiAction.style.backgroundColor = color;
        
        typeWriterEffect(UI.aiDesc, mit.description);
    }

    /**
     * Fetches Heatmap Data
     */
    async function fetchHeatmap() {
        UI.heatmapBtn.disabled = true;
        UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Scanning...';

        try {
            const response = await fetch(CONFIG.heatmapEndpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    lat: state.selectedLat,
                    lon: state.selectedLon
                })
            });

            const data = await response.json();
            
            if (data.status === "success") {
                // If using Standard Map, we need a transparent heatmap
                // If using Satellite, we need a vibrant one
                const heatPoints = data.grid.map(p => [p.lat, p.lon, p.intensity]);

                if (state.heatLayer) map.removeLayer(state.heatLayer);

                state.heatLayer = L.heatLayer(heatPoints, {
                    radius: 30,
                    blur: 20,
                    maxZoom: 15,
                    max: 1.0,
                    gradient: {
                        0.2: 'blue',
                        0.4: 'cyan',
                        0.6: 'lime',
                        0.8: 'yellow',
                        1.0: 'red'
                    }
                }).addTo(map);

                UI.heatmapBtn.innerHTML = '<i class="fa-solid fa-check"></i> Layer Active';
                UI.heatmapBtn.style.borderColor = "var(--primary-cyan)";
                UI.heatmapBtn.style.color = "var(--primary-cyan)";
            }

        } catch (error) {
            console.error("Heatmap Failed", error);
            UI.heatmapBtn.innerHTML = "Scan Failed";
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