import { NextResponse } from 'next/server'
import { fetchBinanceKlines } from '@/lib/market'

// O gráfico de preço usa candles de mercado em TEMPO REAL da Binance,
// não do back-end/Supabase. A integração com a Binance (hosts, mapeamento
// de ranges) fica centralizada em lib/market.ts.
export async function GET(request: Request) {
  const url = new URL(request.url)
  const range = url.searchParams.get('range') ?? '1H'

  const result = await fetchBinanceKlines(range)
  if (!result) {
    return NextResponse.json(
      { error: 'Falha ao buscar candles da Binance', detail: 'Nenhum host da Binance respondeu.', range },
      { status: 502 },
    )
  }

  return NextResponse.json({
    range,
    interval: result.interval,
    chart: result.chart,
    market: result.market,
  })
}

export const dynamic = 'force-dynamic'
export const revalidate = 0
