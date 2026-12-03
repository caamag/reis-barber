import { jsPDF } from 'jspdf'
import { business, formatPrice } from '../data/business'
import { formatPercent, formatPhone, monthLong, monthShort } from './format'
import { SEGMENT_LABEL, type ClientReport } from './clientReport'
import { drawCrown } from './receipt'
import { niceMax, type Ranked, type Report } from './report'

// Paleta (mesma do site; no papel branco usamos o dourado mais escuro)
const INK: [number, number, number] = [18, 18, 18]
const GOLD: [number, number, number] = [201, 162, 74]
const GOLD_DARK: [number, number, number] = [142, 107, 37]
const CREAM: [number, number, number] = [241, 237, 229]
const STONE: [number, number, number] = [120, 113, 104]
const LINE: [number, number, number] = [226, 221, 212]
const SOFT: [number, number, number] = [246, 243, 237]
const SERVICES: [number, number, number] = [168, 133, 58] // #a8853a
const PRODUCTS: [number, number, number] = [77, 139, 224] // #4d8be0
const UP: [number, number, number] = [46, 125, 80]
const DOWN: [number, number, number] = [180, 60, 60]

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Relatório de faturamento dos últimos 12 meses (A4 retrato). */
export function buildReportPdf(report: Report, debtTotal: number, clients?: ClientReport): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth() // 210
  const H = doc.internal.pageSize.getHeight() // 297
  const M = 16
  const first = report.months[0]
  const last = report.months[report.months.length - 1]
  doc.setProperties({ title: `Relatório de faturamento ${business.name}`, author: business.name })

  // ---------- Cabeçalho ----------
  doc.setFillColor(...INK)
  doc.rect(0, 0, W, 34, 'F')
  drawCrown(doc, M + 8, 10, 16)
  doc.setFont('times', 'italic')
  doc.setFontSize(16)
  doc.setTextColor(...GOLD)
  doc.text('Dos', M + 22, 20)
  const dosW = doc.getTextWidth('Dos ')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(...CREAM)
  doc.text('REIS', M + 22 + dosW, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.5)
  doc.setCharSpace(1.8)
  doc.setTextColor(200, 190, 175)
  doc.text('BARBEARIA', M + 22, 25.5)
  doc.setCharSpace(0)
  doc.setFontSize(8)
  doc.text('Relatório de faturamento', W - M, 17, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...CREAM)
  doc.text(`${capitalize(monthLong(first))} a ${monthLong(last)}`, W - M, 23, { align: 'right' })

  // ---------- Destaques ----------
  let y = 44
  const cur = report.rows[report.rows.length - 1]
  const kpis: [string, string, string][] = [
    ['Faturamento total', formatPrice(report.totals.total), 'últimos 12 meses'],
    ['Serviços', formatPrice(report.totals.services.v), `${report.totals.services.n} realizados`],
    ['Produtos', formatPrice(report.totals.products.v), `${report.totals.products.n} vendidos`],
    [
      `Mês atual (${monthShort(last)})`,
      formatPrice(cur.total),
      cur.growth === null ? 'sem base no mês anterior' : `${formatPercent(cur.growth)} vs mês anterior`,
    ],
  ]
  const gap = 4
  const boxW = (W - 2 * M - gap * 3) / 4
  kpis.forEach(([label, value, sub], i) => {
    const x = M + i * (boxW + gap)
    doc.setFillColor(...SOFT)
    doc.roundedRect(x, y, boxW, 22, 2, 2, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...STONE)
    doc.text(label.toUpperCase(), x + 4, y + 6)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...(i === 0 ? GOLD_DARK : INK))
    doc.text(value, x + 4, y + 13.5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...STONE)
    doc.text(sub, x + 4, y + 18.5)
  })
  if (debtTotal > 0) {
    y += 27
    doc.setFontSize(8)
    doc.setTextColor(...STONE)
    doc.text(`Valores em aberto com clientes (a receber): ${formatPrice(debtTotal)}`, M, y)
  }

  // ---------- Gráfico de barras empilhadas ----------
  y += 12
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...INK)
  doc.text('Faturamento por mês', M, y)
  // legenda
  const legend: [string, [number, number, number]][] = [
    ['Serviços', SERVICES],
    ['Produtos', PRODUCTS],
  ]
  let lx = W - M
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  for (const [label, color] of [...legend].reverse()) {
    const tw = doc.getTextWidth(label)
    lx -= tw
    doc.setTextColor(...STONE)
    doc.text(label, lx, y)
    lx -= 5
    doc.setFillColor(...color)
    doc.roundedRect(lx, y - 2.8, 3, 3, 0.6, 0.6, 'F')
    lx -= 6
  }

  const chartTop = y + 6
  const chartH = 58
  const axisW = 16
  const chartX = M + axisW
  const chartW = W - M - chartX
  const max = niceMax(Math.max(...report.rows.map((r) => r.total), 0))
  doc.setLineWidth(0.2)
  for (let i = 0; i <= 4; i++) {
    const gy = chartTop + chartH - (chartH * i) / 4
    doc.setDrawColor(...LINE)
    doc.line(chartX, gy, W - M, gy)
    doc.setFontSize(6.5)
    doc.setTextColor(...STONE)
    doc.text(formatPrice((max * i) / 4).replace(',00', ''), chartX - 2, gy + 1, { align: 'right' })
  }
  const slot = chartW / report.rows.length
  const barW = Math.min(9, slot * 0.6)
  report.rows.forEach((r, i) => {
    const bx = chartX + i * slot + (slot - barW) / 2
    const base = chartTop + chartH
    const hs = (r.services.v / max) * chartH
    const hp = (r.products.v / max) * chartH
    if (hs > 0) {
      doc.setFillColor(...SERVICES)
      doc.rect(bx, base - hs, barW, hs, 'F')
    }
    if (hp > 0) {
      doc.setFillColor(...PRODUCTS)
      doc.rect(bx, base - hs - hp - (hs > 0 ? 0.5 : 0), barW, hp, 'F')
    }
    doc.setFontSize(6.5)
    doc.setTextColor(...STONE)
    doc.text(monthShort(r.month), bx + barW / 2, base + 4, { align: 'center' })
  })

  // ---------- Tabela mensal ----------
  y = chartTop + chartH + 14
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...INK)
  doc.text('Resumo mensal', M, y)
  y += 5
  const cols = [
    { label: 'Mês', x: M + 2, align: 'left' as const },
    { label: 'Serviços (qtd)', x: M + 62, align: 'right' as const },
    { label: 'Serviços (R$)', x: M + 92, align: 'right' as const },
    { label: 'Produtos (qtd)', x: M + 118, align: 'right' as const },
    { label: 'Produtos (R$)', x: M + 146, align: 'right' as const },
    { label: 'Total', x: W - M - 22, align: 'right' as const },
    { label: 'Cresc.', x: W - M - 2, align: 'right' as const },
  ]
  doc.setFillColor(...INK)
  doc.rect(M, y, W - 2 * M, 7, 'F')
  doc.setFontSize(7.5)
  doc.setTextColor(...CREAM)
  cols.forEach((c) => doc.text(c.label, c.x, y + 4.8, { align: c.align }))
  y += 7
  doc.setFont('helvetica', 'normal')
  report.rows.forEach((r, i) => {
    if (i % 2 === 1) {
      doc.setFillColor(...SOFT)
      doc.rect(M, y, W - 2 * M, 6, 'F')
    }
    doc.setFontSize(8)
    doc.setTextColor(...INK)
    const vals = [
      capitalize(monthLong(r.month)),
      String(r.services.n),
      formatPrice(r.services.v),
      String(r.products.n),
      formatPrice(r.products.v),
      formatPrice(r.total),
    ]
    vals.forEach((v, j) => doc.text(v, cols[j].x, y + 4.2, { align: cols[j].align }))
    if (r.growth !== null) {
      doc.setTextColor(...(r.growth >= 0 ? UP : DOWN))
      doc.text(formatPercent(r.growth), cols[6].x, y + 4.2, { align: 'right' })
    } else {
      doc.setTextColor(...STONE)
      doc.text('—', cols[6].x, y + 4.2, { align: 'right' })
    }
    y += 6
  })
  doc.setDrawColor(...INK)
  doc.setLineWidth(0.4)
  doc.line(M, y, W - M, y)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...INK)
  const totalsRow = [
    'Total',
    String(report.totals.services.n),
    formatPrice(report.totals.services.v),
    String(report.totals.products.n),
    formatPrice(report.totals.products.v),
    formatPrice(report.totals.total),
  ]
  totalsRow.forEach((v, j) => doc.text(v, cols[j].x, y + 4.5, { align: cols[j].align }))

  // ---------- Rankings (página 2) ----------
  doc.addPage()
  y = 20
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  doc.text('O que mais faturou nos últimos 12 meses', M, y)
  y += 10
  y = rankingTable(doc, 'Serviços realizados', report.services, SERVICES, M, y, W)
  y += 8
  rankingTable(doc, 'Produtos vendidos', report.products, PRODUCTS, M, y, W)

  // ---------- Clientes (página 3) ----------
  if (clients && clients.clients.length > 0) clientsPage(doc, clients, M, W)

  // ---------- Rodapé em todas as páginas ----------
  const pages = doc.getNumberOfPages()
  const generated = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...STONE)
    doc.text(`${business.name} · gerado em ${generated}`, M, H - 10)
    doc.text(`${p}/${pages}`, W - M, H - 10, { align: 'right' })
  }
  return doc
}

function rankingTable(
  doc: jsPDF,
  title: string,
  items: Ranked[],
  color: [number, number, number],
  M: number,
  y: number,
  W: number,
) {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...INK)
  doc.text(title, M, y)
  y += 4
  if (items.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...STONE)
    doc.text('Nenhum registro no período.', M, y + 4)
    return y + 8
  }
  const total = items.reduce((s, i) => s + i.v, 0)
  const max = items[0].v || 1
  const barX = M + 62
  const barMax = W - M - 60 - barX
  for (const it of items) {
    if (y > 275) {
      doc.addPage()
      y = 20
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...INK)
    doc.text(it.name, M, y + 4, { maxWidth: 58 })
    doc.setFillColor(...color)
    doc.rect(barX, y + 1, Math.max(0.8, (it.v / max) * barMax), 4, 'F')
    doc.setTextColor(...STONE)
    doc.text(`${it.n} un.`, W - M - 42, y + 4, { align: 'right' })
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.text(formatPrice(it.v), W - M - 12, y + 4, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...STONE)
    doc.text(`${Math.round((it.v / total) * 100)}%`, W - M, y + 4, { align: 'right' })
    y += 7
  }
  return y
}

function clientsPage(doc: jsPDF, c: ClientReport, M: number, W: number) {
  doc.addPage()
  let y = 20
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  doc.text('Clientes e recorrência', M, y)
  y += 8

  const kpis: [string, string][] = [
    ['Clientes atendidos', String(c.totals.clients)],
    ['Atendimentos', String(c.totals.visits)],
    ['Taxa de retorno', `${Math.round(c.totals.returningRate)}%`],
    ['Visitas por cliente', c.totals.avgVisits.toLocaleString('pt-BR', { maximumFractionDigits: 1 })],
  ]
  const gap = 4
  const boxW = (W - 2 * M - gap * 3) / 4
  kpis.forEach(([label, value], i) => {
    const x = M + i * (boxW + gap)
    doc.setFillColor(...SOFT)
    doc.roundedRect(x, y, boxW, 17, 2, 2, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...STONE)
    doc.text(label.toUpperCase(), x + 4, y + 6)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...INK)
    doc.text(value, x + 4, y + 13)
  })
  y += 25

  // Clientes por mês
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.text('Clientes por mês (primeira vez / voltaram)', M, y)
  y += 5
  const colW = (W - 2 * M) / c.perMonth.length
  c.perMonth.forEach((m, i) => {
    const x = M + i * colW
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...STONE)
    doc.text(monthShort(m.month), x + colW / 2, y + 3, { align: 'center' })
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(...INK)
    doc.text(String(m.unique), x + colW / 2, y + 8.5, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...STONE)
    doc.text(`${m.fresh} / ${m.returning}`, x + colW / 2, y + 12.5, { align: 'center' })
  })
  y += 20

  // Tabela de clientes
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...INK)
  doc.text('Clientes que mais vieram', M, y)
  y += 4
  const cols = [
    { label: 'Cliente', x: M + 2, align: 'left' as const },
    { label: 'Telefone', x: M + 70, align: 'left' as const },
    { label: 'Visitas', x: M + 122, align: 'right' as const },
    { label: 'Meses', x: M + 138, align: 'right' as const },
    { label: 'Última', x: M + 156, align: 'right' as const },
    { label: 'Grupo', x: W - M - 2, align: 'right' as const },
  ]
  const header = () => {
    doc.setFillColor(...INK)
    doc.rect(M, y, W - 2 * M, 7, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...CREAM)
    cols.forEach((col) => doc.text(col.label, col.x, y + 4.8, { align: col.align }))
    y += 7
  }
  header()
  c.clients.slice(0, 80).forEach((cl, i) => {
    if (y > 280) {
      doc.addPage()
      y = 20
      header()
    }
    if (i % 2 === 1) {
      doc.setFillColor(...SOFT)
      doc.rect(M, y, W - 2 * M, 6, 'F')
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...INK)
    const group = SEGMENT_LABEL[cl.segment] + (cl.away ? ' · sumido' : '')
    const vals = [cl.name, formatPhone(cl.id), String(cl.total), String(cl.monthsActive), monthShort(c.months[cl.lastIdx]), group]
    vals.forEach((v, j) =>
      doc.text(v, cols[j].x, y + 4.2, { align: cols[j].align, maxWidth: j === 0 ? 64 : undefined }),
    )
    y += 6
  })
  if (c.clients.length > 80) {
    doc.setFontSize(7)
    doc.setTextColor(...STONE)
    doc.text(`+ ${c.clients.length - 80} clientes não listados.`, M, y + 5)
  }
}

export function downloadReportPdf(report: Report, debtTotal: number, clients?: ClientReport) {
  const last = report.months[report.months.length - 1]
  buildReportPdf(report, debtTotal, clients).save(`faturamento-dos-reis-${report.months[0]}-a-${last}.pdf`)
}
