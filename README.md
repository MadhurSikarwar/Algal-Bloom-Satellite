# ECOSAT – Algal Bloom Prediction & Analytics Platform

ECOSAT is a web-based project for algal bloom risk assessment that integrates a live satellite-based analytical model with an offline sensor-based analytical model in a single platform.

The system demonstrates how remote sensing concepts, environmental analytics, IoT sensor data, and AI-based reasoning can be combined for academic environmental monitoring applications.

---

## Project Description

Algal blooms negatively impact water quality by reducing dissolved oxygen, introducing toxins, and harming aquatic ecosystems. ECOSAT addresses this problem using two complementary approaches:

1. An online satellite-inspired model that predicts algal bloom risk using latitude and longitude inputs and simulated spectral indices.
2. An offline analytical model that processes ESP32 sensor data to compute algal bloom probability and visualize water quality trends.

Both models are accessible from the same web interface to demonstrate integration and validation of analytical techniques.

---

## Features

Live Satellite-Based Analysis:
- Interactive map-based input (latitude and longitude)
- Algal bloom risk prediction (Low, Moderate, Severe)
- Probability estimation using simulated NDCI values
- Heatmap visualization of bloom intensity
- AI-generated explanation of possible causes and mitigation steps

Offline Sensor Analytics:
- Upload CSV or JSON files from ESP32 sensors
- Analysis of pH, TDS, Turbidity, and Dissolved Oxygen
- Algal bloom probability calculation
- Time-series charts for each parameter
- Exportable PDF report of the analytics dashboard

AI Integration:
- Uses Groq API with LLaMA 3.1 model
- Generates concise, domain-specific causes and solutions for algal blooms
- Focused on explainability rather than prediction accuracy

---

## System Architecture

User Interface (Web Dashboard)
|
|-- Live Satellite Analysis
|   |-- Risk Prediction
|   |-- Heatmap Visualization
|   |-- AI Cause and Mitigation
|
|-- Offline Analytics Module
    |-- Sensor Data Upload
    |-- Analytical Probability Model
    |-- Charts and PDF Export

---

## Methodology

Online Model:
- Procedural simulation of NDCI values inspired by Sentinel-2 data
- Logistic mapping from NDCI to bloom probability
- Risk classification based on threshold ranges

Offline Model:
- Analytical scoring based on:
  - Low dissolved oxygen
  - High turbidity
  - Elevated total dissolved solids
  - pH imbalance
- Produces a probability score between 0 and 100

---

## Tech Stack

Frontend:
- HTML
- CSS
- JavaScript
- Leaflet.js
- Chart.js

Backend:
- Python
- Flask

AI:
- Groq API
- LLaMA-3.1-8B-Instant

---

## Project Structure

ECOSAT/
├── app.py
├── predictor.py
├── templates/
│   ├── index.html
│   └── analytics.html
├── static/
│   ├── style.css
│   └── script.js
├── README.md

---

## How to Run

1. Install dependencies:
   pip install flask groq

2. Add Groq API key in app.py:
   GROQ_API_KEY = "your_api_key_here"

3. Run the application:
   python app.py

4. Open in browser:
   http://localhost:5000

Live Dashboard is available at /
Offline Analytics is available at /analytics

---

## Academic Purpose

This project is developed for academic evaluation and demonstrates:
- Integration of offline analytical models into a web system
- Environmental data analysis using simulated and sensor-based data
- AI-assisted explanation for environmental decision support
- Modular and explainable system design

---

## Author

Madhur Rishi Sikarwar  
Information Science Engineering

---

## Disclaimer

Satellite data and spectral indices used in this project are simulated for academic demonstration. The system is not intended for real-world environmental decision-making without validation.

---

End of README
