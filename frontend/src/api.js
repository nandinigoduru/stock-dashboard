import axios from 'axios'
const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
export const api = axios.create({ baseURL: API_BASE, timeout: 20000 })
export async function fetchCompanies(){ const { data } = await api.get('/api/companies'); return data }
export async function fetchHistory(symbol, days=365){ const { data } = await api.get('/api/history', { params: { symbol, days } }); return data }
export async function fetchMetrics(symbol){ const { data } = await api.get('/api/metrics', { params: { symbol } }); return data }
export async function fetchPredict(symbol){ const { data } = await api.get('/api/predict', { params: { symbol } }); return data }
