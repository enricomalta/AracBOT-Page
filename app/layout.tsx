import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: "AracBot — Bitcoin Intelligence Dashboard",
  description: "Painel privado de inteligência quantitativa para Bitcoin",
  generator: "AracBot",
};
export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#090b0e",
  userScalable: false,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR" className="dark"><body className="antialiased">{children}{process.env.NODE_ENV === 'production' && <Analytics />}</body></html>
}
