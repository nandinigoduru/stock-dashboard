
# Stock Dashboard — Monorepo (Backend + Frontend)

This repository contains a combined FastAPI backend and a React + Vite frontend. The backend serves API endpoints and can optionally fetch live data via yfinance. The frontend is a modern React app with Chart.js and Tailwind CSS for visualization and layout.

## Quick local run (Python only)
1. Backend:
```bash
cd backend
pip install -r requirements.txt
uvicorn backend.main:app --reload
# Open http://127.0.0.1:8000
```
2. Frontend (dev):
```bash
cd frontend
npm install
npm run dev
# Open http://localhost:5173 (dev server proxies to backend at http://localhost:8000)
```

## Run with Docker Compose (both services)
```bash
docker compose up --build
# Backend: http://localhost:8000
# Frontend dev: http://localhost:5173
```

## Deploy to Render (monorepo)
1. Push this repo to GitHub.
2. In Render: Create services using `render.yaml` (it includes backend and a static frontend service).
3. For live prices, set `USE_LIVE=true` in environment variables for the backend service.

## Create GitHub repo and push (example commands)
```bash
git init
git add .
git commit -m "Initial commit - stock dashboard monorepo"
gh repo create your-username/stock-dashboard --public --source=. --remote=origin
git push -u origin main
```

## Notes
- The backend exposes: `/api/companies`, `/api/history`, `/api/metrics`, `/api/predict`.
- Frontend uses these endpoints to render price, RSI, MACD panels.
- For production, build the frontend (`npm run build`) and serve `dist/` with a static server or integrate into the backend static files.

