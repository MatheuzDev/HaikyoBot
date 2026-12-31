// Manga (mangalivre.blog) sem API: lista capítulos em botões e gera PDF com as páginas.
// Stateless: cada botão traz o comando completo (/mangacap slug inicio-fim).
import * as cheerio from 'cheerio'
import PDFDocument from 'pdfkit'
import { enviar } from '../visual.js'
import { caixa, aviso } from '../estilo.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const SITE = 'https://mangalivre.blog'
const POR_GRUPO = 10
const MAX_CAPITULOS_PDF = 10

const slugDe = t => {
  if (/^https?:\/\//i.test(t)) return new URL(t).pathname.split('/').filter(Boolean).pop()
  return t.trim().toLowerCase().replace(/\s+/g, '-')
}

async function html(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return cheerio.load(await r.text())
}

async function capitulosDe(slug) {
  const $ = await html(`${SITE}/manga/${slug}/`)
  const titulo = $('h1').first().text().trim() || slug.replace(/-/g, ' ')
  const capitulos = []
  $('.chapter-grid-link').each((i, el) => {
    capitulos.push({
      numero: $(el).find('.chapter-grid-number span').text().trim() || `${i + 1}`,
      url: $(el).attr('href')
    })
  })
  if (!capitulos.length) throw new Error('nenhum capítulo encontrado')
  capitulos.reverse() // do mais antigo para o mais recente
  return { titulo, capitulos }
}

async function paginasDe(urlCapitulo) {
  const $ = await html(urlCapitulo)
  const srcs = []
  $('.chapter-content img, .reading-content img, .page-break img').each((_, e) => {
    const src = $(e).attr('src') || $(e).attr('data-src') || $(e).attr('data-lazy-src')
    if (src && /\.(jpe?g|png|webp)$/i.test(src) && !/ads|banner|logo/i.test(src)) srcs.push(src)
  })
  return [...new Set(srcs)]
}

async function imagem(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, referer: SITE + '/' }, signal: AbortSignal.timeout(30000) })
  const buf = Buffer.from(await r.arrayBuffer())
  const jpeg = buf[0] === 0xFF && buf[1] === 0xD8
  const png = buf[0] === 0x89 && buf[1] === 0x50
  return jpeg || png ? buf : null
}

function gerarPdf(paginas) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ autoFirstPage: false })
    const partes = []
    doc.on('data', d => partes.push(d))
    doc.on('end', () => resolve(Buffer.concat(partes)))
    doc.on('error', reject)
    for (const buf of paginas) {
      doc.addPage()
      doc.image(buf, 0, 0, { fit: [doc.page.width, doc.page.height], align: 'center', valign: 'center' })
    }
    doc.end()
  })
}

// /manga <nome ou link>: lista os capítulos em grupos de 10, em botões.
async function listar(ctx) {
  const termo = ctx.args.join(' ').trim()
  if (!termo) return ctx.responder(caixa('Manga', `Usa ${ctx.prefixoUsado || '/'}manga <nome ou link>`))
  const slug = slugDe(termo)
  const { titulo, capitulos } = await capitulosDe(slug)
  const p = ctx.prefixoUsado || '/'
  const grupos = []
  for (let i = 0; i < capitulos.length; i += POR_GRUPO) {
    const fim = Math.min(i + POR_GRUPO, capitulos.length)
    grupos.push({ title: `Capítulos ${i + 1}-${fim}`, description: `${fim - i} capítulo(s)`, id: `${p}mangacap ${slug} ${i + 1}-${fim}` })
  }
  const botoes = [{
    name: 'single_select',
    buttonParamsJson: JSON.stringify({ title: '📖 SELECIONAR CAPÍTULOS', sections: [{ title: 'Capítulos', rows: grupos.slice(0, 30) }] })
  }]
  return enviar(ctx.sock, ctx.jid, ctx.m, caixa(titulo, `Total: ${capitulos.length} capítulos`, 'Escolhe um grupo para receber o PDF.').replace('\n', '\n'), { botoes })
}

// /mangacap <slug> <inicio-fim>: baixa esses capítulos e envia um PDF.
async function capitulos(ctx) {
  const [slug, intervalo] = ctx.args
  const m = /^(\d+)-(\d+)$/.exec(intervalo || '')
  if (!slug || !m) return ctx.erro('Pedido de capítulos inválido.')
  const inicio = Number(m[1])
  const fim = Math.min(Number(m[2]), inicio + MAX_CAPITULOS_PDF - 1)
  const { titulo, capitulos: todos } = await capitulosDe(slug)
  const escolhidos = todos.slice(inicio - 1, fim)
  if (!escolhidos.length) return ctx.erro('Esses capítulos não existem.')
  await ctx.sock.sendMessage(ctx.jid, { react: { text: '⏳', key: ctx.m.key } }).catch(() => {})

  const paginas = []
  for (const cap of escolhidos) {
    for (const url of await paginasDe(cap.url).catch(() => [])) {
      const buf = await imagem(url).catch(() => null)
      if (buf) paginas.push(buf)
    }
  }
  if (!paginas.length) return ctx.erro('Não consegui obter as páginas desses capítulos.')
  const pdf = await gerarPdf(paginas)
  const nome = `${titulo}_${inicio}-${fim}.pdf`.replace(/[\\/:*?"<>|]/g, ' ')
  return ctx.sock.sendMessage(ctx.jid, {
    document: pdf,
    mimetype: 'application/pdf',
    fileName: nome,
    caption: caixa(titulo, `Capítulos: ${inicio}-${fim}`, `Páginas: ${paginas.length}`)
  }, { quoted: ctx.m })
}

export async function executar(ctx) {
  if (ctx.cmd === 'manga' || ctx.cmd === 'mangá' || ctx.cmd === 'ler' || ctx.cmd === 'capitulo') return listar(ctx).then(() => true)
  if (ctx.cmd === 'mangacap') return capitulos(ctx).then(() => true)
  return false
}
