import React, { useEffect, useState, useRef } from 'react'
import { Line } from 'react-chartjs-2'
import 'chartjs-adapter-date-fns'
import { fetchCompanies, fetchHistory, fetchMetrics, fetchPredict } from './api'
import { Chart, registerables } from 'chart.js'
Chart.register(...registerables)

function prepareSeries(data){
  const labels = data.map(d => d.date)
  const close = data.map(d => d.close)
  return { labels, close }
}

function movingAverage(arr, window){
  const out = []
  let sum = 0
  for(let i=0;i<arr.length;i++){
    sum += arr[i]
    if(i>=window) sum -= arr[i-window]
    out.push(sum/Math.min(i+1,window))
  }
  return out
}

export default function App(){
  const [companies, setCompanies] = useState([])
  const [active, setActive] = useState(null)
  const [history, setHistory] = useState([])
  const [metrics, setMetrics] = useState(null)
  const [pred, setPred] = useState(null)
  const [loading, setLoading] = useState(false)
  const chartRef = useRef(null)

  useEffect(()=>{ fetchCompanies().then(setCompanies).catch(()=>setCompanies([])) },[])

  useEffect(()=>{
    if(!active) return
    setLoading(true)
    Promise.all([fetchHistory(active.symbol,365), fetchMetrics(active.symbol), fetchPredict(active.symbol)])
      .then(([h, m, p])=>{ setHistory(h); setMetrics(m); setPred(p) })
      .catch(err=>{ console.error(err); setHistory([]); setMetrics(null); setPred(null) })
      .finally(()=>setLoading(false))
  },[active])

  const priceSeries = prepareSeries(history)
  const sma20 = movingAverage(priceSeries.close || [], 20)
  const sma50 = movingAverage(priceSeries.close || [], 50)

  const priceData = {
    labels: priceSeries.labels,
    datasets: [
      { label: 'Close', data: priceSeries.close, borderWidth: 2, tension: 0.1, pointRadius: 0 },
      { label: 'SMA20', data: sma20, borderDash: [4,4], pointRadius: 0 },
      { label: 'SMA50', data: sma50, borderDash: [6,4], pointRadius: 0 }
    ]
  }

  // RSI dataset (compute client-side if metrics.rsi_14 not available across series)
  const rsi_vals = history && history.length ? history.map((d,i)=>d.rsi ?? null) : []
  const macd = metrics ? metrics.macd : null
  const macd_signal = metrics ? metrics.macd_signal : null
  const macd_hist = metrics ? metrics.macd_hist : null

  return (
    <div className="h-screen grid grid-cols-[300px_1fr]">
      <aside className="p-4 border-r overflow-auto">
        <h2 className="text-lg font-semibold mb-2">Companies</h2>
        <div className="space-y-2">
          {companies.map(c=>(
            <div key={c.symbol} className={'p-2 rounded cursor-pointer ' + (active?.symbol===c.symbol ? 'bg-gray-100':'hover:bg-gray-50')} onClick={()=>setActive(c)}>
              <div className="font-medium">{c.symbol}</div>
              <div className="text-sm text-gray-600">{c.name}</div>
            </div>
          ))}
        </div>
      </aside>

      <main className="p-4">
        <header className="mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold">{active ? `${active.name} (${active.symbol})` : 'Select a company'}</h1>
              {metrics && <div className="text-sm text-gray-600">52W High: {metrics.high_52w?.toFixed(2)} · 52W Low: {metrics.low_52w?.toFixed(2)} · Avg Vol: {metrics.avg_volume_60d?.toLocaleString()}</div>}
            </div>
            <div className="text-right">
              <div>Predicted Next Close</div>
              <div className="text-xl font-semibold">{pred ? pred.predicted_next_close?.toFixed(2) : '—'}</div>
            </div>
          </div>
        </header>

        <section className="space-y-4">
          <div className="bg-white p-4 rounded shadow">
            {loading && <div>Loading...</div>}
            {!loading && history && history.length>0 && (
              <div style={{ height: 360 }}>
                <Line ref={chartRef} data={priceData} options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: { x: { type: 'time', time: { unit: 'day' } }, y: { beginAtZero: false } },
                  plugins: { legend: { display: true } }
                }} />
              </div>
            )}
            {!loading && (!history || history.length===0) && <div className="p-6 text-center text-gray-500">No data available</div>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded shadow">
              <h3 className="font-semibold mb-2">RSI (14)</h3>
              {metrics && metrics.rsi_14 ? <div className="text-lg font-medium">{metrics.rsi_14?.toFixed(2)}</div> : <div className="text-sm text-gray-500">RSI available per metrics endpoint</div>}
            </div>
            <div className="bg-white p-4 rounded shadow">
              <h3 className="font-semibold mb-2">MACD</h3>
              <div className="text-sm">MACD: {metrics?.macd?.toFixed(4) ?? '—'}</div>
              <div className="text-sm">Signal: {metrics?.macd_signal?.toFixed(4) ?? '—'}</div>
              <div className="text-sm">Hist: {metrics?.macd_hist?.toFixed(4) ?? '—'}</div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
