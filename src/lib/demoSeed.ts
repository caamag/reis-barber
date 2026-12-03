import { collection, doc, getDocs, increment, serverTimestamp, writeBatch } from 'firebase/firestore'
import { db } from './firebase'
import { services } from '../data/business'
import { lastMonths } from '../services/stats'

/*
 * DADOS DE EXEMPLO (só aparece com `npm run dev`, nunca no site publicado).
 * Cria produtos, devedores, clientes e 12 meses de faturamento para visualizar os gráficos.
 *  - produtos: ids começando com "demo-"
 *  - devedores: telefones 1190000000X
 *  - faturamento: soma (increment) em stats/{mês}, sem apagar o que já existe
 * "Apagar dados de exemplo" remove os produtos/devedores de exemplo e TODO o faturamento.
 */

const DEMO_PRODUCTS = [
  { id: 'demo-pomada', name: 'Pomada modeladora', description: 'Efeito seco, fixação forte, 80g', price: 35, stock: 14 },
  { id: 'demo-oleo', name: 'Óleo para barba', description: 'Hidrata e perfuma, 30ml', price: 40, stock: 8 },
  { id: 'demo-shampoo', name: 'Shampoo para barba', description: '', price: 32, stock: 10 },
  { id: 'demo-balm', name: 'Balm pós-barba', description: 'Acalma a pele depois da navalha', price: 30, stock: 2 },
  { id: 'demo-minoxidil', name: 'Minoxidil 5%', description: 'Frasco 60ml', price: 90, stock: 5 },
  { id: 'demo-pente', name: 'Pente de madeira', description: '', price: 18, stock: 0 },
]

const DEMO_DEBTS = [
  {
    phone: '11900000001',
    name: 'Rafael Souza (exemplo)',
    items: [
      { daysAgo: 20, time: '10:00', service: 'Corte de cabelo', value: 30 },
      { daysAgo: 6, time: '15:20', service: 'Barba', value: 20 },
    ],
  },
  { phone: '11900000002', name: 'Lucas Andrade (exemplo)', items: [{ daysAgo: 3, time: '09:40', service: 'Luzes', value: 85 }] },
  { phone: '11900000003', name: 'Diego Martins (exemplo)', items: [{ daysAgo: 12, time: '18:00', service: 'Corte de cabelo', value: 30 }] },
]

/** Gerador pseudoaleatório com semente fixa (resultados sempre parecidos). */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

const isoDaysAgo = (today: string, days: number) => {
  const [y, m, d] = today.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d - days))
  return dt.toISOString().slice(0, 10)
}

export async function seedDemoData(today: string) {
  const rand = rng(42)
  const months = lastMonths(today.slice(0, 7))
  const price = Object.fromEntries(services.map((s) => [s.name, s.price]))
  // Quantidade média por mês no início; cresce ~4% ao mês, com dezembro mais forte
  const baseCount: Record<string, number> = {
    'Corte de cabelo': 70,
    Barba: 35,
    Pezinho: 18,
    Sobrancelha: 14,
    Luzes: 3,
  }
  const dayOfMonth = Number(today.slice(8, 10))

  // Clientes de exemplo com perfis diferentes: fiéis, recorrentes, só 1 mês e sumidos
  const FIRST = ['João', 'Pedro', 'Mateus', 'Gabriel', 'Bruno', 'Thiago', 'André', 'Felipe', 'Gustavo', 'Henrique', 'Igor', 'Caio', 'Vitor', 'Leandro', 'Marcos', 'Renato', 'Samuel', 'Daniel', 'Eduardo', 'Otávio']
  const LAST = ['Silva', 'Santos', 'Oliveira', 'Lima', 'Costa', 'Pereira', 'Almeida', 'Ribeiro', 'Carvalho', 'Gomes']
  const profiles = ['fiel', 'fiel', 'fiel', 'rec', 'rec', 'rec', 'rec', 'once', 'once', 'away'] as const
  const demoClients = Array.from({ length: 48 }, (_, k) => {
    const name = `${FIRST[k % FIRST.length]} ${LAST[(k * 7) % LAST.length]}`
    const phone = `119000${String(1000 + k).padStart(5, '0')}`
    return {
      phone,
      name: `${name} (exemplo)`,
      email: `${name.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(' ', '.')}${k}@exemplo.com`,
      profile: profiles[k % profiles.length],
      start: Math.floor(rand() * 10), // mês em que começou a vir
    }
  })

  const batch = writeBatch(db)

  months.forEach((month, i) => {
    const trend = 1 + i * 0.04
    const season = month.endsWith('-12') || month.endsWith('-01') ? 1.3 : month.endsWith('-07') ? 0.85 : 1
    // mês atual: proporcional aos dias que já passaram
    const partial = i === months.length - 1 ? Math.max(0.1, dayOfMonth / 30) : 1
    const svc: Record<string, { n: ReturnType<typeof increment>; v: ReturnType<typeof increment> }> = {}
    for (const [name, base] of Object.entries(baseCount)) {
      const n = Math.max(0, Math.round(base * trend * season * partial * (0.85 + rand() * 0.3)))
      if (n > 0) svc[name] = { n: increment(n), v: increment(n * price[name]) }
    }
    const prod: Record<string, { name: string; n: ReturnType<typeof increment>; v: ReturnType<typeof increment> }> = {}
    for (const p of DEMO_PRODUCTS) {
      const n = Math.round((p.price > 50 ? 1.5 : 4) * trend * season * partial * rand() * 1.6)
      if (n > 0) prod[p.id] = { name: p.name, n: increment(n), v: increment(n * p.price) }
    }
    const clients: Record<string, { name: string; email: string; n: ReturnType<typeof increment> }> = {}
    for (const c of demoClients) {
      const chance =
        i < c.start ? 0
        : c.profile === 'fiel' ? 0.9
        : c.profile === 'rec' ? 0.45
        : c.profile === 'away' ? (i < months.length - 3 ? 0.8 : 0)
        : i === c.start ? 1 : 0
      if (rand() < chance * partial || (c.profile === 'once' && i === c.start)) {
        const n = c.profile === 'fiel' && rand() < 0.35 ? 2 : 1
        clients[c.phone] = { name: c.name, email: c.email, n: increment(n) }
      }
    }
    batch.set(doc(db, 'stats', month), { month, services: svc, products: prod, clients }, { merge: true })
  })

  for (const { id, ...p } of DEMO_PRODUCTS) batch.set(doc(db, 'products', id), p)

  for (const d of DEMO_DEBTS) {
    const items = d.items.map(({ daysAgo, ...i }) => ({ ...i, date: isoDaysAgo(today, daysAgo) }))
    batch.set(doc(db, 'debts', d.phone), {
      name: d.name,
      phone: d.phone,
      total: items.reduce((s: number, i) => s + i.value, 0),
      items,
      updatedAt: serverTimestamp(),
    })
  }

  await batch.commit()
}

export async function clearDemoData() {
  const stats = await getDocs(collection(db, 'stats'))
  const batch = writeBatch(db)
  stats.docs.forEach((d) => batch.delete(d.ref))
  DEMO_PRODUCTS.forEach((p) => batch.delete(doc(db, 'products', p.id)))
  DEMO_DEBTS.forEach((d) => batch.delete(doc(db, 'debts', d.phone)))
  await batch.commit()
}
