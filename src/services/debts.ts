import { arrayUnion, collection, doc, increment, onSnapshot, runTransaction, serverTimestamp, type WriteBatch } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { addServiceRevenue, monthOf } from './stats'

/*
 * debts/{telefone} → um documento por cliente que saiu devendo (o telefone é o id,
 * então várias dívidas do mesmo cliente ficam juntas).
 *   { name, phone, total, items: [{ date, time, service, value }], updatedAt }
 * Quando o cliente paga, o item sai da lista e entra no faturamento do mês do pagamento.
 * Se não sobrar nada, o documento é apagado (libera espaço no banco).
 */

export type DebtItem = { date: string; time: string; service: string; value: number }
export type Debt = { phone: string; name: string; total: number; items: DebtItem[] }

const debtRef = (phone: string) => doc(db, 'debts', phone)

/** Lança uma dívida (dentro de um batch). */
export function addDebt(batch: WriteBatch, client: { name: string; phone: string }, item: DebtItem) {
  batch.set(
    debtRef(client.phone),
    {
      name: client.name,
      phone: client.phone,
      total: increment(item.value),
      items: arrayUnion(item),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}

export function subscribeDebts(onData: (items: Debt[]) => void, onError: (err: Error) => void) {
  return onSnapshot(
    collection(db, 'debts'),
    (snap) =>
      onData(
        snap.docs
          .map((d) => {
            const data = d.data()
            const items = ((data.items ?? []) as DebtItem[]).sort((a, b) =>
              (a.date + a.time).localeCompare(b.date + b.time),
            )
            return {
              phone: d.id,
              name: (data.name as string) ?? '',
              items,
              total: items.reduce((s, i) => s + i.value, 0),
            }
          })
          .filter((d) => d.items.length > 0)
          .sort((a, b) => b.total - a.total),
      ),
    onError,
  )
}

const sameItem = (a: DebtItem, b: DebtItem) => a.date === b.date && a.time === b.time && a.service === b.service

/**
 * Marca como pago: tira os itens da dívida e soma no faturamento do mês do pagamento (`today`).
 * Sem `only`, quita tudo. Apaga o documento quando não sobra nada.
 */
export async function payDebt(phone: string, today: string, only?: DebtItem) {
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(debtRef(phone))
    if (!snap.exists()) return
    const items = (snap.data().items ?? []) as DebtItem[]
    const paid = only ? items.filter((i) => sameItem(i, only)) : items
    const rest = only ? items.filter((i) => !sameItem(i, only)) : []

    addServiceRevenue(tx, monthOf(today), paid)

    if (rest.length === 0) tx.delete(debtRef(phone))
    else
      tx.update(debtRef(phone), {
        items: rest,
        total: rest.reduce((s, i) => s + i.value, 0),
        updatedAt: serverTimestamp(),
      })
  })
}
