
import os
import sqlite3
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import pandas as pd

# Optional live data via yfinance
USE_LIVE = os.getenv("USE_LIVE", "false").lower() in ["1","true","yes","y"]

try:
    import yfinance as yf  # only used if USE_LIVE is true
except Exception:
    yf = None

DB_PATH = os.getenv("DB_PATH", "prices.db")
SAMPLE_DATA = os.getenv("SAMPLE_DATA", os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "sample_prices.csv"))

COMPANIES = [
    {
        "symbol": "TCS.NS",
        "name": "Tata Consultancy Services"
    },
    {
        "symbol": "INFY.NS",
        "name": "Infosys Limited"
    },
    {
        "symbol": "RELIANCE.NS",
        "name": "Reliance Industries"
    },
    {
        "symbol": "HDFCBANK.NS",
        "name": "HDFC Bank"
    },
    {
        "symbol": "ICICIBANK.NS",
        "name": "ICICI Bank"
    },
    {
        "symbol": "LT.NS",
        "name": "Larsen & Toubro"
    },
    {
        "symbol": "HINDUNILVR.NS",
        "name": "Hindustan Unilever"
    },
    {
        "symbol": "ITC.NS",
        "name": "ITC Limited"
    },
    {
        "symbol": "BHARTIARTL.NS",
        "name": "Bharti Airtel"
    },
    {
        "symbol": "TATASTEEL.NS",
        "name": "Tata Steel"
    },
    {
        "symbol": "SBIN.NS",
        "name": "State Bank of India"
    },
    {
        "symbol": "ASIANPAINT.NS",
        "name": "Asian Paints"
    }
]

app = FastAPI(title="Stock Market Dashboard API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static frontend
static_dir = os.path.join(os.path.dirname(__file__), "static")
app.mount("/", StaticFiles(directory=static_dir, html=True), name="static")

def init_db():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """CREATE TABLE IF NOT EXISTS prices (
            date TEXT,
            symbol TEXT,
            open REAL,
            high REAL,
            low REAL,
            close REAL,
            volume INTEGER,
            PRIMARY KEY (date, symbol)
        )"""
    )
    conn.commit()
    conn.close()

def load_sample_data_to_db():
    if not os.path.exists(SAMPLE_DATA):
        return
    df = pd.read_csv(SAMPLE_DATA)
    conn = sqlite3.connect(DB_PATH)
    df.to_sql("prices", conn, if_exists="append", index=False)
    conn.close()

def fetch_from_db(symbol: str, days: int = 365):
    conn = sqlite3.connect(DB_PATH)
    q = """SELECT date, open, high, low, close, volume
           FROM prices
           WHERE symbol = ?
           ORDER BY date ASC"""
    df = pd.read_sql_query(q, conn, params=(symbol,))
    conn.close()
    if days and len(df) > 0:
        df = df.tail(days)
    return df

def save_df_to_db(symbol: str, df: pd.DataFrame):
    if df is None or df.empty:
        return
    df = df.reset_index(drop=False)
    # Normalize columns to our schema
    cols = {c.lower(): c for c in df.columns}
    # Try to detect 'Date' column
    if 'date' not in [c.lower() for c in df.columns]:
        if 'datetime' in cols:
            df.rename(columns={cols['datetime']:'date'}, inplace=True)
        elif 'index' in cols:
            df.rename(columns={cols['index']:'date'}, inplace=True)
    # Ensure needed columns
    for col in ['Open','High','Low','Close','Volume']:
        if col not in df.columns and col.lower() in cols:
            df.rename(columns={cols[col.lower()]:col}, inplace=True)
    out = df[['date','Open','High','Low','Close','Volume']].copy()
    out['symbol'] = symbol
    out.rename(columns={'Open':'open','High':'high','Low':'low','Close':'close','Volume':'volume'}, inplace=True)
    # Make date strings
    out['date'] = pd.to_datetime(out['date']).dt.date.astype(str)
    conn = sqlite3.connect(DB_PATH)
    out[['date','symbol','open','high','low','close','volume']].to_sql("prices", conn, if_exists="append", index=False)
    conn.close()

@app.on_event("startup")
def startup_event():
    init_db()
    # Seed DB with sample data if empty
    conn = sqlite3.connect(DB_PATH); c = conn.cursor()
    c.execute("SELECT COUNT(*) FROM prices")
    count = c.fetchone()[0]; conn.close()
    if count == 0:
        load_sample_data_to_db()

@app.get("/api/companies")
def get_companies():
    return COMPANIES

@app.get("/api/history")
def get_history(symbol: str, days: int = 365):
    symbol = symbol.upper()
    if symbol not in [c['symbol'] for c in COMPANIES]:
        raise HTTPException(404, detail="Symbol not supported in this demo. Try one from /api/companies.")
    # Try DB
    df = fetch_from_db(symbol, days)
    if (df is None or df.empty) and USE_LIVE:
        if yf is None:
            raise HTTPException(500, detail="yfinance not available")
        try:
            hist = yf.Ticker(symbol).history(period="2y")
            if hist is not None and not hist.empty:
                save_df_to_db(symbol, hist)
                df = fetch_from_db(symbol, days)
        except Exception as e:
            # fall back to empty
            df = pd.DataFrame()
    return df.to_dict(orient="records")

def calc_rsi(series, period=14):
    delta = series.diff()
    up = delta.clip(lower=0)
    down = -1 * delta.clip(upper=0)
    ma_up = up.ewm(alpha=1/period, adjust=False).mean()
    ma_down = down.ewm(alpha=1/period, adjust=False).mean()
    rs = ma_up / (ma_down + 1e-9)
    rsi = 100 - (100 / (1 + rs))
    return rsi


def calc_macd(series, span_short=12, span_long=26, span_signal=9):
    ema_short = series.ewm(span=span_short, adjust=False).mean()
    ema_long = series.ewm(span=span_long, adjust=False).mean()
    macd = ema_short - ema_long
    signal = macd.ewm(span=span_signal, adjust=False).mean()
    hist = macd - signal
    return macd, signal, hist


def calc_indicators(df: pd.DataFrame):
    out = df.copy()
    out['sma_20'] = out['close'].rolling(window=20, min_periods=1).mean()
    out['ema_20'] = out['close'].ewm(span=20, adjust=False).mean()
    out['sma_50'] = out['close'].rolling(window=50, min_periods=1).mean()
    return out

@app.get("/api/metrics")
def get_metrics(symbol: str):
    df = fetch_from_db(symbol, days=400)
    if df is None or df.empty:
            # RSI and MACD computed above
return {}
    out = calc_indicators(df)
    high_52w = float(out['high'].tail(252).max()) if len(out) >= 1 else None
    low_52w = float(out['low'].tail(252).min()) if len(out) >= 1 else None
    avg_vol = float(out['volume'].tail(60).mean()) if len(out) >= 1 else None
    last_close = float(out['close'].iloc[-1])
    return {
        "symbol": symbol,
        "last_close": last_close,
        "high_52w": high_52w,
        "low_52w": low_52w,
        "avg_volume_60d": int(avg_vol) if avg_vol is not None else None,
    }

@app.get("/api/predict")
def predict_next_close(symbol: str):
    \"\\"Very simple baseline model: Linear regression on closing prices over time.\"\\"
    from sklearn.linear_model import LinearRegression
    import numpy as np
    df = fetch_from_db(symbol, days=120)
    if df is None or df.empty or len(df) < 5:
        raise HTTPException(400, detail="Not enough data to predict.")
    y = df['close'].values
    X = np.arange(len(y)).reshape(-1,1)
    model = LinearRegression().fit(X, y)
    next_idx = np.array([[len(y)]])
    pred = float(model.predict(next_idx)[0])
    return {"symbol": symbol, "predicted_next_close": pred}

# Health check
@app.get("/api/health")
def health():
    return {"status":"ok","use_live":USE_LIVE}
