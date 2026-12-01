import { services } from '../data/business'

export const priceOf = (name: string) => services.find((s) => s.name === name)?.price ?? 0

export function formatPhone(d: string) {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return d
}

export const firstName = (name: string) => name.trim().split(' ')[0]

export const whatsappChat = (phone: string, message: string) =>
  `https://wa.me/55${phone}?text=${encodeURIComponent(message)}`

const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
]

/** "2026-03" → "mar/26" */
export const monthShort = (m: string) => `${MONTHS_SHORT[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`
/** "2026-03" → "março de 2026" */
export const monthLong = (m: string) => `${MONTHS_LONG[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`

/** "2026-03-05" → "05/03" */
export const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** Variação percentual; null quando não há base de comparação. */
export const growth = (current: number, previous: number) =>
  previous > 0 ? ((current - previous) / previous) * 100 : null

export const formatPercent = (p: number) =>
  `${p > 0 ? '+' : ''}${p.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
