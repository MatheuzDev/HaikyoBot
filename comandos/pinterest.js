// Pinterest sem API da Zone: lê a página pública de pesquisa (JSON embutido) e envia em álbum.
import { enviar } from '../visual.js'
import { caixa, aviso } from '../estilo.js'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

// Percorre o JSON da página e recolhe pins com imagem ou vídeo.
function recolher(no, acumulado = []) {
  if (!no || typeof no !== 'object') return acumulado
  if (Array.isArray(no)) { no.forEach(x => recolher(x, acumulado)); return acumulado }
  const imagem = no.images?.orig?.url || no.images?.['736x']?.url
  const videos = no.videos?.video_list ? Object.values(no.videos.video_list) : []
  const mp4 = videos.find(v => v?.url && /\.mp4/i.test(v.url))?.url
  if (imagem || mp4) acumulado.push({ imagem, video: mp4 })
  for (const v of Object.values(no)) recolher(v, acumulado)
  return acumulado
}

export async function pesquisar(termo, tipo, limite) {
  const url = `https://br.pinterest.com/search/pins/?q=${encodeURIComponent(termo)}`
  const html = await (await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(20000) })).text()
  const m = html.match(/<script id="__PWS_DATA__"[^>]*>([\s\S]*?)<\/script>/)
  if (!m) throw new Error('página de pesquisa sem dados')
  const achados = recolher(JSON.parse(m[1]))
  const filtrados = tipo === 'video' ? achados.filter(a => a.video) : achados.filter(a => a.imagem)
  const unicos = [...new Map(filtrados.map(a => [tipo === 'video' ? a.video : a.imagem, a])).values()]
  return unicos.slice(0, limite)
}

export async function executar(ctx) {
  const partes = ctx.args.join(' ').split('|').map(p => p.trim()).filter(Boolean)
  const termo = partes.shift()
  if (!termo) return ctx.responder(caixa('Pinterest', `Usa ${ctx.prefixoUsado || '/'}pin gatos |6|vídeo`))
  let limite = 10
  let tipo = 'image'
  for (const p of partes) {
    if (/^\d+$/.test(p)) limite = Math.max(1, Math.min(10, Number(p)))
    else if (/^v[ií]deos?$/i.test(p)) tipo = 'video'
  }
  await ctx.sock.sendMessage(ctx.jid, { react: { text: '🔍', key: ctx.m.key } }).catch(() => {})
  const itens = await pesquisar(termo, tipo, limite)
  if (!itens.length) return ctx.erro(`Nenhum resultado para ${termo}.`)
  const album = itens.map(i => tipo === 'video'
    ? { video: { url: i.video }, caption: '' }
    : { image: { url: i.imagem }, caption: '' })
  await ctx.sock.sendMessage(ctx.jid, { albumMessage: album }, { quoted: ctx.m })
  return ctx.sock.sendMessage(ctx.jid, { react: { text: '✅', key: ctx.m.key } }).catch(() => {})
}
