const listEl = document.getElementById('company-list');
const searchEl = document.getElementById('search');
const rangeEl = document.getElementById('range');
const sma20El = document.getElementById('sma20');
const ema20El = document.getElementById('ema20');
const sma50El = document.getElementById('sma50');

const mSymbol = document.getElementById('m-symbol');
const mLast = document.getElementById('m-last');
const mHigh = document.getElementById('m-high');
const mLow = document.getElementById('m-low');
const mVol = document.getElementById('m-vol');
const mPred = document.getElementById('m-pred');

let companies = [];
let chart;

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

function renderCompanies() {
  const q = (searchEl.value || '').toLowerCase().trim();
  listEl.innerHTML = '';
  companies
    .filter(c => c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))
    .forEach(c => {
      const li = document.createElement('li');
      li.innerHTML = `<strong>${c.symbol}</strong><span>${c.name}</span>`;
      li.onclick = () => loadSymbol(c.symbol);
      listEl.appendChild(li);
    });
}

function prepareSeries(data) {
  const labels = data.map(d => d.date);
  const close = data.map(d => d.close);
  const sma20 = movingAverage(close, 20);
  const ema20 = exponentialMA(close, 20);
  const sma50 = movingAverage(close, 50);

  const datasets = [{
    label: 'Close',
    data: close,
    yAxisID: 'y',
    borderWidth: 2,
    tension: 0.1,
    pointRadius: 0
  }];

  if (sma20El.checked) datasets.push({ label: 'SMA 20', data: sma20, yAxisID: 'y', borderWidth: 1, pointRadius: 0 });
  if (ema20El.checked) datasets.push({ label: 'EMA 20', data: ema20, yAxisID: 'y', borderWidth: 1, pointRadius: 0 });
  if (sma50El.checked) datasets.push({ label: 'SMA 50', data: sma50, yAxisID: 'y', borderWidth: 1, pointRadius: 0 });

  return { labels, datasets };
}

function movingAverage(arr, window) {
  const out = [];
  let sum = 0;
  for (let i = 0; i < arr.length; i++) {
    sum += arr[i];
    if (i >= window) sum -= arr[i - window];
    out.push(sum / Math.min(i + 1, window));
  }
  return out;
}

function exponentialMA(arr, span) {
  const k = 2 / (span + 1);
  const out = [];
  let prev = arr[0];
  for (let i = 0; i < arr.length; i++) {
    const val = (arr[i] * k) + (prev * (1 - k));
    out.push(val);
    prev = val;
  }
  return out;
}

async function loadSymbol(symbol) {
  const days = parseInt(rangeEl.value, 10);
  const data = await fetchJSON(`/api/history?symbol=${symbol}&days=${days}`);
  const metrics = await fetchJSON(`/api/metrics?symbol=${symbol}`);
  const pred = await fetchJSON(`/api/predict?symbol=${symbol}`).catch(() => null);

  mSymbol.textContent = symbol;
  mLast.textContent = metrics.last_close?.toFixed(2) ?? '—';
  mHigh.textContent = metrics.high_52w?.toFixed(2) ?? '—';
  mLow.textContent = metrics.low_52w?.toFixed(2) ?? '—';
  mVol.textContent = metrics.avg_volume_60d?.toLocaleString() ?? '—';
  mPred.textContent = pred?.predicted_next_close ? pred.predicted_next_close.toFixed(2) : '—';

  const series = prepareSeries(data);
  const ctx = document.getElementById('priceChart').getContext('2d');
  if (chart) chart.destroy();
  chart = new Chart(ctx, {
    type: 'line',
    data: series,
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: { beginAtZero: false }
      },
      plugins: {
        legend: { display: true }
      }
    }
  });
}

async function boot() {
  companies = await fetchJSON('/api/companies');
  renderCompanies();
  if (companies.length) loadSymbol(companies[0].symbol);
}

searchEl.addEventListener('input', renderCompanies);
rangeEl.addEventListener('change', () => { if (mSymbol.textContent !== '—') loadSymbol(mSymbol.textContent); });
sma20El.addEventListener('change', () => { if (mSymbol.textContent !== '—') loadSymbol(mSymbol.textContent); });
ema20El.addEventListener('change', () => { if (mSymbol.textContent !== '—') loadSymbol(mSymbol.textContent); });
sma50El.addEventListener('change', () => { if (mSymbol.textContent !== '—') loadSymbol(mSymbol.textContent); });

boot();
