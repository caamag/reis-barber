import { addDoc, collection, deleteDoc, doc, onSnapshot, runTransaction, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { addProductRevenue, monthOf } from './stats'

/*
 * products/{id} → produtos vendidos na barbearia.
 *   { name, description, price, stock }
 * Uma venda não cria documento: só baixa o estoque e soma no stats/{mês}.
 */

export type Product = { id: string; name: string; description: string; price: number; stock: number }
export type ProductInput = Omit<Product, 'id'>

export function subscribeProducts(onData: (items: Product[]) => void, onError: (err: Error) => void) {
  return onSnapshot(
    collection(db, 'products'),
    (snap) =>
      onData(
        snap.docs
          .map((d) => {
            const data = d.data() as Partial<Omit<Product, 'id'>>
            return { id: d.id, name: data.name ?? '', description: data.description ?? '', price: data.price ?? 0, stock: data.stock ?? 0 }
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      ),
    onError,
  )
}

const clean = (p: ProductInput): ProductInput => ({
  name: p.name.trim(),
  description: p.description.trim(),
  price: Math.round(p.price * 100) / 100,
  stock: Math.max(0, Math.floor(p.stock)),
})

export const createProduct = (p: ProductInput) => addDoc(collection(db, 'products'), clean(p))
export const updateProduct = (id: string, p: ProductInput) => updateDoc(doc(db, 'products', id), clean(p))
export const deleteProduct = (id: string) => deleteDoc(doc(db, 'products', id))

export class OutOfStockError extends Error {
  constructor(public available: number) {
    super('Estoque insuficiente')
  }
}

/** Registra uma venda: baixa o estoque e soma no faturamento do mês de `today`. */
export async function sellProduct(id: string, qty: number, today: string) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, 'products', id)
    const snap = await tx.get(ref)
    if (!snap.exists()) throw new Error('Produto não encontrado')
    const p = snap.data() as ProductInput
    if (p.stock < qty) throw new OutOfStockError(p.stock)
    tx.update(ref, { stock: p.stock - qty })
    addProductRevenue(tx, monthOf(today), { id, name: p.name }, qty, Math.round(p.price * qty * 100) / 100)
  })
}
