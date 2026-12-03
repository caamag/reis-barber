import { collection, doc, getDocs, onSnapshot, query, where, writeBatch, type DocumentReference } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { addDays, slotId } from '../lib/schedule'
import { addDebt } from './debts'
import { addServiceRevenue, clientVisitFields, monthOf } from './stats'

/**
 * Agendamentos que já passaram ficam guardados por alguns dias esperando o barbeiro
 * confirmar (Concluído / Não compareceu). Depois disso são apagados automaticamente.
 */
export const PENDING_DAYS = 7

export type Appointment = {
  id: string
  name: string
  phone: string
  email?: string // agendamentos antigos não têm
  service: string
  date: string // YYYY-MM-DD
  time: string // HH:mm
  status: string
}

/**
 * Escuta em tempo real os agendamentos a partir de uma data (inclusive).
 * Só funciona para admins (regras do Firestore). A ordenação é feita no cliente
 * para não precisar de índice composto.
 */
export function subscribeAppointmentsFrom(
  fromDate: string,
  onData: (items: Appointment[]) => void,
  onError: (err: Error) => void,
) {
  const q = query(collection(db, 'appointments'), where('date', '>=', fromDate))
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
        .filter((a) => a.status === 'scheduled')
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      onData(items)
    },
    onError,
  )
}

/**
 * Limpeza do banco:
 *  - horários ocupados (slots) de dias anteriores a `today`;
 *  - agendamentos não confirmados com mais de PENDING_DAYS dias.
 * Só funciona logado (regras do Firestore). Retorna quantos agendamentos foram apagados.
 */
export async function purgePastAppointments(today: string): Promise<number> {
  const [appointments, slots] = await Promise.all([
    getDocs(query(collection(db, 'appointments'), where('date', '<', addDays(today, -PENDING_DAYS)))),
    getDocs(query(collection(db, 'slots'), where('date', '<', today))),
  ])

  const refs: DocumentReference[] = [...appointments.docs.map((d) => d.ref), ...slots.docs.map((d) => d.ref)]
  if (refs.length === 0) return 0

  // Um batch do Firestore aceita no máximo 500 operações
  for (let i = 0; i < refs.length; i += 450) {
    const batch = writeBatch(db)
    refs.slice(i, i + 450).forEach((ref) => batch.delete(ref))
    await batch.commit()
  }
  return appointments.size
}

export type Outcome = 'paid' | 'owing' | 'noshow' | 'cancel'

/**
 * Fecha um agendamento. Em todos os casos o agendamento é apagado (não guardamos histórico):
 *  - paid:   soma o serviço no faturamento do mês do atendimento (stats/{YYYY-MM});
 *  - owing:  joga o valor na lista de devedores (debts/{telefone});
 *  - paid e owing também contam uma visita do cliente no mês do atendimento (relatório de clientes);
 *  - noshow: só apaga.
 *  - cancel: apaga e também libera o horário (slot) para outro cliente agendar.
 * Tudo num único batch: ou grava tudo, ou nada.
 */
export async function closeAppointment(a: Appointment, outcome: Outcome, price: number) {
  const batch = writeBatch(db)
  const visit = clientVisitFields(a)
  if (outcome === 'paid') addServiceRevenue(batch, monthOf(a.date), [{ service: a.service, value: price }], visit)
  if (outcome === 'owing') {
    addServiceRevenue(batch, monthOf(a.date), [], visit) // só a visita; o valor entra quando ele pagar
    addDebt(batch, { name: a.name, phone: a.phone }, { date: a.date, time: a.time, service: a.service, value: price })
  }
  batch.delete(doc(db, 'appointments', a.id))
  if (outcome === 'cancel') batch.delete(doc(db, 'slots', slotId(a.date, a.time)))
  await batch.commit()
}
