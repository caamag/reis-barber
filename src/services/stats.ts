import {
  collection,
  doc,
  getDocs,
  increment,
  query,
  where,
  writeBatch,
  type DocumentData,
  type Transaction,
  type WriteBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

/*
 * stats/{YYYY-MM} → UM documento por mês com tudo já somado (nunca guardamos cada venda).
 *   {
 *     month: 'YYYY-MM',
 *     services: { 'Corte de cabelo': { n: 12, v: 360 }, ... },          // n = quantidade, v = valor (R$)
 *     products: { [productId]: { name: 'Pomada', n: 3, v: 105 }, ... }, // nome guardado p/ o histórico
 *     clients:  { [telefone]: { name, email, n: 2 }, ... },             // visitas de cada cliente no mês
 *   }
 * Os clientes ficam aqui (e não numa coleção própria) para serem apagados junto com o mês:
 * ~80 bytes por cliente por mês, ou seja, mesmo 500 clientes/mês dão ~40 KB por documento.
 * Cada documento fica com poucos centenas de bytes. Com no máximo 12 meses guardados,
 * o faturamento inteiro ocupa alguns KB no Firestore, não importa quantos atendimentos.
 * As somas usam increment(), então várias gravações ao mesmo tempo não se atrapalham.
 */

export type Counter = { n: number; v: number }
export type MonthStats = {
  month: string
  services: Record<string, Counter>
  products: Record<string, Counter & { name: string }>
  clients: Record<string, ClientVisits>
}

/** Visitas de um cliente num mês (chave = telefone). */
export type ClientVisits = { name: string; email: string; n: number }

export const MONTHS_KEPT = 12

/** "YYYY-MM" a partir de "YYYY-MM-DD". */
export const monthOf = (date: string) => date.slice(0, 7)

/** Soma (ou subtrai) meses de um "YYYY-MM". */
export function addMonths(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + delta
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** Os 12 meses exibidos, do mais antigo ao atual. */
export const lastMonths = (current: string, count = MONTHS_KEPT) =>
  Array.from({ length: count }, (_, i) => addMonths(current, i - count + 1))

const statsRef = (month: string) => doc(db, 'stats', month)

// Batch ou transação: os dois têm set(ref, dados, { merge })
type Writer = WriteBatch | Transaction
const setMerge = (w: Writer, month: string, data: DocumentData) => (w as WriteBatch).set(statsRef(month), data, { merge: true })

/** Campos de uma visita de cliente, para juntar numa escrita do documento do mês. */
export const clientVisitFields = (client: { phone: string; name: string; email?: string }) => ({
  clients: { [client.phone]: { name: client.name, email: client.email ?? '', n: increment(1) } },
})

/**
 * Soma serviços pagos no mês informado (dentro de um batch ou transação).
 * Recebe uma lista para gravar tudo numa única escrita no documento do mês.
 * `extra` permite gravar outros campos (ex: a visita do cliente) na mesma escrita.
 */
export function addServiceRevenue(
  w: Writer,
  month: string,
  items: { service: string; value: number }[],
  extra: DocumentData = {},
) {
  const services: Record<string, { n: ReturnType<typeof increment>; v: ReturnType<typeof increment> }> = {}
  const totals: Record<string, Counter> = {}
  for (const { service, value } of items) {
    const t = (totals[service] ??= { n: 0, v: 0 })
    t.n += 1
    t.v += value
  }
  for (const [name, t] of Object.entries(totals)) services[name] = { n: increment(t.n), v: increment(t.v) }
  if (items.length === 0 && Object.keys(extra).length === 0) return
  setMerge(w, month, { month, ...(items.length ? { services } : {}), ...extra })
}

/** Soma a venda de um produto no mês informado (dentro de um batch ou transação). */
export function addProductRevenue(
  w: Writer,
  month: string,
  product: { id: string; name: string },
  qty: number,
  value: number,
) {
  setMerge(w, month, {
    month,
    products: { [product.id]: { name: product.name, n: increment(qty), v: increment(value) } },
  })
}

/** Meses a partir de `fromMonth` (inclusive). */
export async function fetchStatsFrom(fromMonth: string): Promise<MonthStats[]> {
  const snap = await getDocs(query(collection(db, 'stats'), where('month', '>=', fromMonth)))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      month: d.id,
      services: (data.services ?? {}) as MonthStats['services'],
      products: (data.products ?? {}) as MonthStats['products'],
      clients: (data.clients ?? {}) as MonthStats['clients'],
    }
  })
}

/** Apaga os meses anteriores a `cutoffMonth`. Retorna quantos foram removidos. */
export async function purgeStatsBefore(cutoffMonth: string): Promise<number> {
  const snap = await getDocs(query(collection(db, 'stats'), where('month', '<', cutoffMonth)))
  if (snap.empty) return 0
  const batch = writeBatch(db)
  snap.docs.forEach((d) => batch.delete(d.ref))
  await batch.commit()
  return snap.size
}

export const sumCounters = (rec: Record<string, Counter>) =>
  Object.values(rec).reduce((acc, c) => ({ n: acc.n + (c.n ?? 0), v: acc.v + (c.v ?? 0) }), { n: 0, v: 0 })
