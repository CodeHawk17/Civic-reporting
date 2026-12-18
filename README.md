# Civic Problem Reporting & Resolution System

Full-stack web application built with **FastAPI + MongoDB (Motor)** on the backend and **HTML, CSS, JavaScript, Leaflet Maps, and Chart.js** on the frontend.

## Project Structure

```
civic-problem-reporting-system/
├── backend/
│   ├── .env.example
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   └── requirements.txt
├── frontend/
│   ├── app.js
│   ├── index.html
│   └── styles.css
└── README.md
```

## Quick Start

1. **Start MongoDB** on `mongodb://localhost:27017` (or copy `backend/.env.example` to `backend/.env` and set your MongoDB Atlas `MONGO_URI`).
2. **Run the Backend**:
   ```bash
   cd backend
   python -m venv venv
   # Windows: venv\Scripts\activate
   # macOS/Linux: source venv/bin/activate
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```
3. **Run the Frontend**:
   ```bash
   cd frontend
   python -m http.server 5500
   ```
   Open `http://localhost:5500` in your browser.
