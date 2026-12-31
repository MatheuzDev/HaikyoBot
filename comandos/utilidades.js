// Pesquisas, ficheiros (links diretos, MediaFire, Drive, MEGA, APK, PDF), clima e gestão.
import fs from 'fs'
import os from 'os'
import path from 'path'
import net from 'net'
import dns from 'dns/promises'
import crypto from 'crypto'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { fileURLToPath } from 'url'
import * as cheerio from 'cheerio'
import PDFDocument from 'pdfkit'
import sharp from 'sharp'
import { caixa, caixaCrua, sucesso } from '../estilo.js'
import { grupo, salvarGrupos, prefs } from '../estado.js'
import { desembrulhar } from '../util.js'
import { gerarCartaz } from '../cartaz.js'
import { pesquisar } from './pinterest.js'
import { mediaCitada } from './figurinhas.js'

const correr = promisify(execFile)
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const LIMITE = 60 * 1024 * 1024

// ---------- Downloads seguros: nunca aceder à rede interna do servidor ----------
const privado = ip => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168)
  }
  return !/^[23]/.test(ip)
}

async function pedir(url, saltos = 0) {
  const u = new URL(url)
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Link inválido.')
  const ips = await dns.lookup(u.hostname.replace(/^\[|\]$/g, ''), { all: true })
  if (ips.some(i => privado(i.address))) throw new Error('Esse link não é permitido.')
  const r = await fetch(u, { headers: { 'user-agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(180000) })
  if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
    if (saltos >= 5) throw new Error('O link redireciona demasiadas vezes.')
    return pedir(new URL(r.headers.get('location'), u).href, saltos + 1)
  }
  if (!r.ok) throw new Error(`O link respondeu HTTP ${r.status}.`)
  return r
}

async function corpo(resposta) {
  if (Number(resposta.headers.get('content-length')) > LIMITE) throw new Error('O ficheiro passa de 60 MB.')
  const partes = []
  let total = 0
  for await (const p of resposta.body) {
    total += p.length
    if (total > LIMITE) throw new Error('O ficheiro passa de 60 MB.')
    partes.push(p)
  }
  return Buffer.concat(partes)
}

const nomeDe = r => {
  const cd = r.headers.get('content-disposition') || ''
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="?([^";]+)/i.exec(cd)
  let nome = m?.[1] || new URL(r.url).pathname.split('/').pop() || 'ficheiro'
  try { nome = decodeURIComponent(nome) } catch {}
  return path.basename(nome).slice(0, 100)
}

const enviarDocumento = (ctx, buffer, fileName, mimetype = 'application/octet-stream') =>
  ctx.sock.sendMessage(ctx.jid, { document: buffer, fileName, mimetype }, { quoted: ctx.m })

async function direto(ctx, url, nome) {
  const r = await pedir(url)
  const tipo = (r.headers.get('content-type') || 'application/octet-stream').split(';')[0]
  if (tipo === 'text/html') throw new Error('Esse link abre uma página, não um ficheiro (pode ser privado).')
  return enviarDocumento(ctx, await corpo(r), nome || nomeDe(r), tipo)
}

async function mediafire(ctx, url) {
  const $ = cheerio.load(await (await pedir(url)).text())
  const botao = $('#downloadButton')
  const cifrado = botao.attr('data-scrambled-url')
  const alvo = cifrado ? Buffer.from(cifrado, 'base64').toString() : botao.attr('href')
  if (!/^https?:/.test(alvo || '')) throw new Error('Não encontrei o ficheiro nesse link do MediaFire.')
  return direto(ctx, alvo)
}

async function drive(ctx, url) {
  const id = /\/d\/([\w-]+)/.exec(url)?.[1] || new URL(url).searchParams.get('id')
  if (!id) throw new Error('Indica o link de um ficheiro do Google Drive.')
  return direto(ctx, `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`)
}

// MEGA: os ficheiros públicos vêm cifrados (AES-128) e a chave está no próprio link.
async function mega(ctx, url) {
  const m = /(?:\/file\/|#!)([\w-]+)[#!]([\w-]+)/.exec(url)
  if (!m) throw new Error('Indica o link de um ficheiro MEGA (pastas não são suportadas).')
  const k = Buffer.from(m[2], 'base64url')
  if (k.length !== 32) throw new Error('A chave do link MEGA está incompleta.')
  const chave = Buffer.from(k.subarray(0, 16).map((v, i) => v ^ k[i + 16]))
  const iv = Buffer.concat([k.subarray(16, 24), Buffer.alloc(8)])
  const resposta = await fetch('https://g.api.mega.co.nz/cs', { method: 'POST', body: JSON.stringify([{ a: 'g', g: 1, p: m[1] }]), signal: AbortSignal.timeout(20000) })
  const [info] = [await resposta.json()].flat()
  if (!info?.g) throw new Error('O ficheiro MEGA não está disponível.')
  if (info.s > LIMITE) throw new Error('O ficheiro passa de 60 MB.')
  const attr = crypto.createDecipheriv('aes-128-cbc', chave, Buffer.alloc(16)).setAutoPadding(false)
  const texto = Buffer.concat([attr.update(Buffer.from(info.at, 'base64url')), attr.final()]).toString().replace(/\0+$/, '')
  const nome = JSON.parse(texto.slice(4)).n || 'ficheiro'
  const cifrado = await corpo(await pedir(info.g))
  const d = crypto.createDecipheriv('aes-128-ctr', chave, iv)
  return enviarDocumento(ctx, Buffer.concat([d.update(cifrado), d.final()]), path.basename(nome))
}

async function apk(ctx, termo) {
  const r = await fetch(`https://ws75.aptoide.com/api/7/apps/search/query=${encodeURIComponent(termo)}/limit=1`, { signal: AbortSignal.timeout(20000) })
  const app = (await r.json()).datalist?.list?.[0]
  if (!app?.file?.path) return ctx.responder(caixa('APK', `Não encontrei: ${termo}`))
  const info = caixaCrua('APK', `Nome: ${app.name}`, `Pacote: ${app.package}`, `Versão: ${app.file.vername}`, `Tamanho: ${(app.size / 1048576).toFixed(1)} MB`, 'Fonte: Aptoide. Confirma o editor antes de instalar.')
  await ctx.responder(info)
  if (app.size > LIMITE) return ctx.responder(caixa('APK', `Grande demais para enviar. Link: ${app.file.path}`))
  return enviarDocumento(ctx, await corpo(await pedir(app.file.path)), `${app.package}.apk`, 'application/vnd.android.package-archive')
}

// PDF a partir de texto (escrito ou citado) ou de uma imagem.
async function pdf(ctx) {
  const imagem = await mediaCitada(ctx, ['imageMessage'])
  const q = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  const texto = ctx.resto.trim() || q?.conversation || q?.extendedTextMessage?.text
  if (!imagem && !texto) return ctx.responder(caixa('PDF', 'Escreve o texto depois do comando, ou responde a um texto, imagem ou link direto.'))
  const png = imagem && await sharp(imagem.buffer).rotate().png().toBuffer()
  const doc = new PDFDocument({ margin: 40 })
  const partes = []
  const fim = new Promise((res, rej) => { doc.on('data', d => partes.push(d)); doc.on('end', () => res(Buffer.concat(partes))); doc.on('error', rej) })
  if (png) doc.image(png, 40, 40, { fit: [doc.page.width - 80, doc.page.height - 80], align: 'center' })
  else doc.fontSize(12).text(texto)
  doc.end()
  return enviarDocumento(ctx, await fim, 'documento.pdf', 'application/pdf')
}

// ---------- Pesquisas ----------
async function web(ctx, termo, titulo) {
  let itens = []
  try {
    const r = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(termo)}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) })
    const $ = cheerio.load(await r.text())
    $('a.result__a').each((_, a) => {
      const bruto = new URL($(a).attr('href'), 'https://duckduckgo.com')
      itens.push(`${$(a).text().trim()}\n${bruto.searchParams.get('uddg') || bruto.href}`)
    })
  } catch (e) { console.error('[search]', e.message) }
  if (!itens.length) {
    const r = await fetch(`https://pt.wikipedia.org/w/api.php?action=query&list=search&format=json&srsearch=${encodeURIComponent(termo.replace(/site:\S+/, ''))}`, { headers: { 'user-agent': 'HaikyoBot/3.2' }, signal: AbortSignal.timeout(20000) })
    itens = ((await r.json()).query?.search || []).map(x => `${x.title}\nhttps://pt.wikipedia.org/?curid=${x.pageid}`)
  }
  return ctx.responder(caixaCrua(titulo, itens.slice(0, 5).map((x, i) => `${i + 1}. ${x}`).join('\n\n') || 'Sem resultados.'))
}

async function tiktokBusca(ctx, termo) {
  const r = await fetch(`https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(termo)}&count=5`, { signal: AbortSignal.timeout(30000) })
  const videos = (await r.json()).data?.videos || []
  const itens = videos.slice(0, 5).map((v, i) => `${i + 1}. ${(v.title || 'Sem título').slice(0, 80)}\nhttps://www.tiktok.com/@${v.author?.unique_id}/video/${v.video_id}`)
  return ctx.responder(caixaCrua('TikTok', itens.join('\n\n') || 'Sem resultados.'))
}

async function imagens(ctx, termo, quantas) {
  const itens = await pesquisar(termo, 'image', quantas)
  if (!itens.length) return ctx.responder(caixa('Imagens', 'Sem resultados.'))
  for (const i of itens) await ctx.sock.sendMessage(ctx.jid, { image: { url: i.imagem } }, { quoted: ctx.m })
}

async function clima(ctx, termo) {
  const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=${encodeURIComponent(termo)}`, { signal: AbortSignal.timeout(15000) })).json()
  const c = geo.results?.[0]
  if (!c) return ctx.responder(caixa('Clima', `Cidade não encontrada: ${termo}`))
  const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.latitude}&longitude=${c.longitude}&timezone=auto&forecast_days=1&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max`, { signal: AbortSignal.timeout(15000) })).json()
  return ctx.responder(caixaCrua('Clima',
    `Local: ${c.name}, ${c.country || ''}`,
    `Agora: ${j.current.temperature_2m} °C (sensação ${j.current.apparent_temperature} °C)`,
    `Hoje: ${j.daily.temperature_2m_min[0]} a ${j.daily.temperature_2m_max[0]} °C`,
    `Chuva: ${j.daily.precipitation_probability_max[0] ?? '—'}%`,
    `Humidade: ${j.current.relative_humidity_2m}%`,
    `Vento: ${j.current.wind_speed_10m} km/h`))
}

// Catbox é público: quem tiver o link vê o ficheiro.
async function tourl(ctx) {
  const media = await mediaCitada(ctx, ['imageMessage', 'videoMessage', 'audioMessage', 'documentMessage', 'stickerMessage'])
  if (!media) return ctx.erro('Marca uma imagem, vídeo, áudio ou documento.')
  const ext = (media.conteudo.mimetype || '').split('/')[1]?.split(';')[0].replace(/\W/g, '') || 'bin'
  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('fileToUpload', new Blob([media.buffer]), `ficheiro.${ext}`)
  const r = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: form, signal: AbortSignal.timeout(90000) })
  const link = (await r.text()).trim()
  if (!r.ok || !link.startsWith('https://')) throw new Error('O serviço de alojamento recusou o ficheiro.')
  return ctx.responder(caixaCrua('Link', link, 'Atenção: o link é público.'))
}

// ---------- Gestão ----------
// O zip leva só o código: sem .env, sessão, dados nem node_modules.
const ZIPAR = `
import os, sys, zipfile
raiz, saida = sys.argv[1], sys.argv[2]
fora = {'sessao', 'dados', 'node_modules', '.git'}
with zipfile.ZipFile(saida, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, pastas, ficheiros in os.walk(raiz):
        pastas[:] = [p for p in pastas if p not in fora]
        for f in ficheiros:
            if f.startswith('.env') and f != '.env.example':
                continue
            c = os.path.join(base, f)
            if not os.path.islink(c):
                z.write(c, os.path.relpath(c, raiz))
`

async function gestao(ctx) {
  const { cmd, args, sock, jid, m, eu, meta, admin, dono, responder, erro, grupo: ehGrupo } = ctx
  const valor = (args[0] || '').toLowerCase()
  const soDono = () => erro('Acesso restrito ao dono do bot.')

  if (cmd === 'hidetag' || cmd === 'bot' || cmd === 'bangp' || cmd === 'bv1' || cmd === 'bv2') {
    if (!ehGrupo) return erro('Este comando só funciona em grupos.')
    if (cmd === 'bangp' ? !dono : !admin && !dono) return cmd === 'bangp' ? soDono() : erro('Apenas administradores têm acesso a este comando.')
  }
  if (cmd === 'hidetag') {
    const q = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
    const texto = ctx.resto || q?.conversation || q?.extendedTextMessage?.text
    if (!texto) return erro('Escreve o texto do aviso.')
    return sock.sendMessage(jid, { text: texto, mentions: meta?.participants?.map(x => x.id) || [] })
  }
  if (cmd === 'bot' || cmd === 'bangp') {
    const campo = cmd === 'bot' ? 'desligado' : 'banido'
    if (cmd === 'bot' && !['on', 'off'].includes(valor)) return erro('Usa bot on ou off.')
    grupo(jid)[campo] = cmd === 'bot' ? valor === 'off' : valor !== 'off'
    salvarGrupos()
    return responder(sucesso(grupo(jid)[campo]
      ? (cmd === 'bot' ? 'Bot desligado neste grupo. Liga com bot on.' : 'Grupo banido: o bot só obedece ao dono. Anula com bangp off.')
      : 'Bot ativo neste grupo.'))
  }
  if (cmd === 'bv1' || cmd === 'bv2') {
    const url = await sock.profilePictureUrl(eu, 'image').catch(() => null)
    const foto = url ? Buffer.from(await (await fetch(url)).arrayBuffer()) : null
    const naImagem = cmd === 'bv1'
    const imagem = await gerarCartaz('bv', { jid, slot: cmd, foto: naImagem ? foto : null, nome: naImagem ? m.pushName : '', titulo: naImagem ? 'Bem-vindo(a)!' : '', numero: naImagem ? meta?.participants?.length : undefined })
    return sock.sendMessage(jid, { image: imagem, caption: naImagem ? '' : caixaCrua('Boas-vindas', `Bem-vindo(a), @${eu.split('@')[0]}!`), mentions: [eu] }, { quoted: m })
  }

  if (!dono) return soDono()
  if (cmd === 'entrar') {
    const codigo = /chat\.whatsapp\.com\/([\w-]{15,})/.exec(ctx.resto)?.[1]
    if (!codigo) return erro('Indica o link de convite do grupo.')
    await sock.groupAcceptInvite(codigo)
    return responder(sucesso('Entrei no grupo (ou o pedido ficou à espera de aprovação).'))
  }
  if (cmd === 'zip') {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'zip-'))
    try {
      const saida = path.join(pasta, 'bot.zip')
      await correr('python3', ['-c', ZIPAR, raiz, saida], { timeout: 60000 })
      // Vai sempre para o privado de quem pediu.
      const privadoJid = m.key.fromMe ? sock.user.id.replace(/:\d+/, '') : eu
      await sock.sendMessage(privadoJid, { document: fs.readFileSync(saida), fileName: 'haikyo-bot.zip', mimetype: 'application/zip' })
      if (privadoJid !== jid) await responder(sucesso('Enviei o código no privado.'))
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true })
    }
    return
  }
  if (cmd === 'atualizar') {
    if (!fs.existsSync(path.join(raiz, '.git'))) return erro('Esta instalação não é um repositório git, por isso não há de onde atualizar.')
    const { stdout } = await correr('git', ['-C', raiz, 'pull', '--ff-only'], { timeout: 60000 })
    if (/up.to.date|atualizado/i.test(stdout)) return responder(sucesso('Já está atualizado.'))
    await responder(sucesso('Atualizado. A reiniciar (precisa de um gestor de processos, ex.: pm2 ou Docker). Se o package.json mudou, corre npm install.'))
    process.exit(1)
  }
}

const GESTAO = ['hidetag', 'bot', 'bangp', 'bv1', 'bv2', 'entrar', 'zip', 'atualizar']

// comando -> [função, exemplo de uso]
const COM_TERMO = {
  search: [(c, t) => web(c, t, 'Pesquisa'), 'tema'],
  igsearch: [(c, t) => web(c, `site:instagram.com ${t}`, 'Instagram'), 'nome'],
  tiktoksearch: [tiktokBusca, 'dança'],
  pinterestsearch: [(c, t) => imagens(c, t, 5), 'gatos'],
  imagesearch: [(c, t) => imagens(c, t, 5), 'gatos'],
  image: [(c, t) => imagens(c, t, 1), 'gatos'],
  img: [(c, t) => imagens(c, t, 1), 'gatos'],
  wallpaper: [(c, t) => imagens(c, `${t} wallpaper 4k`, 3), 'montanhas'],
  clima: [clima, 'Lisboa'],
  apk: [apk, 'nome da app']
}
const COM_LINK = { mediafire, gdrive: drive, drive, mega, document: direto }

export async function executar(ctx) {
  const { cmd, responder, erro } = ctx
  const p = ctx.prefixoUsado || '/'
  const termo = ctx.args.join(' ').trim()
  const link = ctx.args.find(a => /^https?:\/\//i.test(a))
  try {
    if (GESTAO.includes(cmd)) await gestao(ctx)
    else if (COM_TERMO[cmd]) {
      const [fn, exemplo] = COM_TERMO[cmd]
      if (!termo) await responder(caixa(cmd, `Exemplo: ${p}${cmd} ${exemplo}`))
      else await fn(ctx, termo)
    } else if (COM_LINK[cmd]) {
      if (!link) await responder(caixa(cmd, `Escreve ${p}${cmd} e o link.`))
      else await COM_LINK[cmd](ctx, link)
    } else if (cmd === 'pdf') await (link ? direto(ctx, link) : pdf(ctx))
    else if (cmd === 'tourl') await tourl(ctx)
    else if (cmd === 'modapk') await responder(caixa(cmd, `Não distribuo apps modificadas/pirateadas (e costumam trazer malware). Usa ${p}apk para a versão normal.`))
    else if (cmd === 'terabox') await responder(caixa(cmd, 'O TeraBox exige sessão iniciada para descarregar, por isso o bot não consegue.'))
    else if (cmd === 'zippyshare') await responder(caixa(cmd, 'O Zippyshare encerrou em 2023.'))
    else return false
  } catch (e) {
    console.error(`[${cmd}]`, e.message)
    await erro(`Não consegui executar ${cmd}: ${e.message}`)
  }
  return true
}
