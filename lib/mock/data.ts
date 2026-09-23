export const marketData = {
  price: 104382.12, change24h: 2.84, volume: '38.4B', openInterest: '18.2B', funding: '0.008%', volatility: '42.6%', dominance: '52.8%', imbalance: '+12.4%',
}

export const chartData = [
  { time: '00:00', price: 102840, forecast: null }, { time: '04:00', price: 103420, forecast: null }, { time: '08:00', price: 102980, forecast: null }, { time: '12:00', price: 103760, forecast: null }, { time: '16:00', price: 104120, forecast: 104120 }, { time: '20:00', price: 103880, forecast: 104380 }, { time: '00:00', price: 104382, forecast: 104920 }, { time: '04:00', price: null, forecast: 105420 }, { time: '08:00', price: null, forecast: 105080 }, { time: '12:00', price: null, forecast: 105760 },
]

export const indicators = [
  ['RSI', '43.2', 'Neutral', 'neutral'], ['MACD', '+182.4', 'Positive', 'positive'], ['ADX', '24.8', 'Moderate', 'neutral'], ['ATR', '1,842', 'Normal', 'neutral'], ['OBV', '2.84M', 'Rising', 'positive'], ['Bollinger Bands', '62%', 'Mid-range', 'neutral'], ['Funding Rate', '0.008%', 'Positive', 'warning'], ['Open Interest', '$18.2B', 'Stable', 'neutral'],
]

export const patterns = [['Bull Flag', '4H', 'Bullish', '78%', 'Hoje, 09:42', 'Active'], ['Double Bottom', '1H', 'Bullish', '71%', 'Hoje, 07:18', 'Confirmed'], ['Triangle', '24H', 'Neutral', '64%', 'Ontem, 21:06', 'Forming'], ['Head & Shoulders', '7D', 'Bearish', '58%', 'Ontem, 14:32', 'Invalidated']]

export const predictions = [['Hoje, 12:00', '1H', '$104,120', 'UP', '$104,920', '78%', '$104,382', 'Acerto', '0.51%', 'Validated'], ['Hoje, 08:00', '4H', '$103,760', 'UP', '$104,420', '72%', '$104,120', 'Acerto', '0.28%', 'Validated'], ['Ontem, 20:00', '1H', '$102,980', 'DOWN', '$102,540', '66%', '$103,760', 'Erro', '1.19%', 'Validated'], ['Ontem, 16:00', '24H', '$102,420', 'UP', '$104,100', '69%', '$103,880', 'Acerto', '0.23%', 'Validated']]

export const signals = [['Hoje, 12:00', 'BTC/USDT', 'BUY', '78%', '$104,382', 'Momentum + estrutura de mercado', 'RF + GB', 'Active'], ['Hoje, 08:00', 'BTC/USDT', 'HOLD', '64%', '$103,760', 'RSI neutro, volume confirmando', 'RF + GB', 'Closed'], ['Ontem, 20:00', 'BTC/USDT', 'SELL', '66%', '$102,980', 'Resistência de curto prazo', 'RF + GB', 'Closed']]

export const executions = [['12:00', 'Success', '42s', 'Binance, News API', 'UP 78%', 'BUY', '—'], ['11:00', 'Success', '38s', 'Binance, News API', 'UP 74%', 'HOLD', '—'], ['10:00', 'Warning', '1m 12s', 'Binance', 'NEUTRAL 58%', 'HOLD', 'Sentiment unavailable'], ['09:00', 'Success', '44s', 'Binance, News API', 'UP 69%', 'BUY', '—']]

export const performance = [['Random Forest + Gradient Boost', '1H', '842', '68.4%', '1.12%', 'Hoje, 12:00'], ['Random Forest + Gradient Boost', '4H', '418', '72.1%', '1.86%', 'Hoje, 12:00'], ['Random Forest + Gradient Boost', '24H', '176', '65.9%', '3.42%', 'Hoje, 12:00']]

export const risk = [['Capital', '$25,000'], ['Available Capital', '$22,840'], ['Position Size', '$2,160'], ['Risk per Trade', '1.0%'], ['Stop Loss', '2.4%'], ['Take Profit', '4.8%'], ['Risk / Reward', '1 : 2.0'], ['Exposure', '8.6%'], ['Active Positions', '1'], ['Max Drawdown', '7.2%']]

export const api = { market: marketData, chart: chartData, indicators, patterns, predictions, signals, executions, performance, risk }
// TODO: replace mock service with authenticated API
export type MockApi = typeof api
export const mockApi = Promise.resolve(api)

export async function getMockSession() { return { authenticated: false } }
export async function logout() { /* TODO: POST /api/auth/logout with HTTP-only cookie */ }

export const navItems = [
  ['Dashboard', '/dashboard', 'LayoutDashboard'], ['Market', '/market', 'CandlestickChart'], ['Predictions', '/predictions', 'BrainCircuit'], ['Signals', '/signals', 'RadioTower'], ['Patterns', '/patterns', 'ScanSearch'], ['Performance', '/performance', 'ChartNoAxesCombined'], ['Risk', '/risk', 'ShieldCheck'], ['History', '/history', 'History'], ['Settings', '/settings', 'Settings'],
]

export const pageTitles: Record<string, [string, string]> = {
  '/dashboard': ['Dashboard', 'Visão geral do estado atual do sistema'], '/market': ['Market', 'Dados de mercado e microestrutura'], '/predictions': ['Predictions', 'Histórico de previsões do modelo'], '/signals': ['Signals', 'Decisões geradas pelo AracBot'], '/patterns': ['Patterns', 'Padrões gráficos detectados'], '/performance': ['Performance', 'Validação e métricas históricas'], '/risk': ['Risk', 'Métricas preparadas para o RiskManager'], '/history': ['History', 'Execuções horárias do bot'], '/settings': ['Settings', 'Configurações do dashboard'],
}

export const historyEvents = [['Market data collected', '12:00:03'], ['Indicators calculated', '12:00:12'], ['ML prediction generated', '12:00:31'], ['Signal generated', '12:00:42']]
export const accuracy = [{ day: '01/09', value: 62 }, { day: '05/09', value: 66 }, { day: '09/09', value: 64 }, { day: '13/09', value: 71 }, { day: '17/09', value: 68 }, { day: '21/09', value: 74 }]
