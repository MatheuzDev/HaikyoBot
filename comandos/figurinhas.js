// Figurinhas de texto, packs por tema, nome/autor do pack e conversões.
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { execFile } from 'child_process'
import { promisify } from 'util'
import sharp from 'sharp'
import pino from 'pino'
import { downloadMediaMessage } from 'baileys'
import cfg from '../config.js'
import { caixa, sucesso } from '../estilo.js'
import { prefs, salvarPrefs } from '../estado.js'
import { desembrulhar } from '../util.js'
import { pesquisar } from './pinterest.js'

const correr = promisify(execFile)
const logger = pino({ level: 'silent' })
const FFMPEG = () => process.env.FFMPEG_PATH || 'ffmpeg'
const TRANSPARENTE = { r: 0, g: 0, b: 0, alpha: 0 }

async function comPasta(fn) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'fig-'))
  try { return await fn(pasta) } finally { fs.rmSync(pasta, { recursive: true, force: true }) }
}

// Mensagem própria ou citada com um dos tipos pedidos.
export async function mediaCitada(ctx, tipos) {
  const propria = desembrulhar(ctx.msg)
  const citada = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  const fonte = tipos.some(t => propria[t]) ? propria : citada && tipos.some(t => citada[t]) ? citada : null
  if (!fonte) return null
  const tipo = tipos.find(t => fonte[t])
  const meu = fonte === propria
  const conteudo = fonte[tipo]
  if (Number(conteudo.fileLength || 0) > 25 * 1024 * 1024) throw new Error('O ficheiro passa de 25 MB.')
  const buffer = await downloadMediaMessage(
    { key: { remoteJid: ctx.jid, id: meu ? ctx.m.key.id : ctx.info.stanzaId, participant: meu ? ctx.m.key.participant : ctx.info.participant }, message: fonte },
    'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage })
  return { buffer, tipo, conteudo }
}

export async function marcarPack(webp, pack = cfg.nomeBot, autor = cfg.donoNome) {
  const { default: webpmux } = await import('node-webpmux')
  const img = new webpmux.Image()
  await img.load(webp)
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': crypto.randomUUID(), 'sticker-pack-name': pack, 'sticker-pack-publisher': autor, emojis: ['🤍'] }))
  const cab = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x41, 0x57, 7, 0, 0, 0, 0, 0, 0x16, 0, 0, 0])
  const exif = Buffer.concat([cab, json])
  exif.writeUIntLE(json.length, 14, 4)
  img.exif = exif
  return img.save(null)
}

async function enviarFig(ctx, webp) {
  const meu = prefs.packs?.[ctx.eu] || {}
  const final = await marcarPack(webp, meu.pack, meu.autor).catch(() => webp)
  await ctx.sock.sendMessage(ctx.jid, { sticker: final }, { quoted: ctx.m })
}

const paraSticker = buffer => sharp(buffer).resize(512, 512, { fit: 'contain', background: TRANSPARENTE }).webp({ quality: 80 }).toBuffer()

// ---------- Texto ----------
const escapar = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function partir(texto, largura) {
  const linhas = ['']
  for (let palavra of texto.split(/\s+/)) {
    while ([...palavra].length > largura) {
      const c = [...palavra]
      linhas.push(c.slice(0, largura).join(''))
      palavra = c.slice(largura).join('')
    }
    const atual = linhas.at(-1)
    if (!atual) linhas[linhas.length - 1] = palavra
    else if ([...atual].length + [...palavra].length < largura) linhas[linhas.length - 1] = `${atual} ${palavra}`
    else linhas.push(palavra)
  }
  return linhas.filter(Boolean)
}

function svgTexto(texto, { cor = '#fff', contorno = '#000', fundo, angulo = 0, escala = 1 } = {}) {
  const largura = Math.max(7, Math.ceil(Math.sqrt([...texto].length * 2.2)))
  const linhas = partir(texto, largura)
  const tamanho = Math.floor(Math.min(130, 480 / (Math.max(...linhas.map(l => [...l].length)) * 0.68), 440 / (linhas.length * 1.2)))
  const inicio = 256 - (linhas.length - 1) * tamanho * 0.6 + tamanho * 0.35
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${fundo ? `<rect width="512" height="512" fill="${fundo}"/>` : ''}
<g transform="translate(256 256) rotate(${angulo}) scale(${escala}) translate(-256 -256)" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="${tamanho}" text-anchor="middle" fill="${cor}" stroke="${contorno}" stroke-width="${contorno === 'none' ? 0 : tamanho / 12}" paint-order="stroke">
${linhas.map((l, i) => `<text x="256" y="${inicio + i * tamanho * 1.2}">${escapar(l)}</text>`).join('')}</g></svg>`)
}

const CORES = ['#ff1744', '#ff9100', '#ffea00', '#00e676', '#00b0ff', '#651fff', '#f500ab']
// 15 estilos: [cores, contorno, movimento]
const ESTILOS = [
  [CORES, '#000'], [['#ff1744', '#fff'], '#000'], [['#00e5ff', '#2979ff'], '#001'], [['#00e676', '#c6ff00'], '#020'], [['#ffea00', '#ff6d00'], '#200'],
  [['#f500ab', '#d500f9'], '#fff'], [CORES, '#fff'], [CORES, '#000', 'pulsa'], [CORES, '#000', 'balanca'], [['#fff'], '#000', 'pulsa'],
  [['#ffd700', '#fff8b0'], '#5a3d00', 'balanca'], [['#ff1744', '#000'], '#fff', 'pulsa'], [CORES, '#111', 'gira'], [['#18ffff'], '#00363a', 'balanca'], [['#ff80ab', '#ea80fc'], '#000', 'gira']
]

async function animado(ctx, texto, n) {
  const [cores, contorno, mov] = ESTILOS[n]
  return comPasta(async pasta => {
    for (let i = 0; i < 12; i++) {
      const onda = Math.sin(i / 12 * Math.PI * 2)
      const svg = svgTexto(texto, {
        cor: cores[i % cores.length], contorno,
        angulo: mov === 'balanca' ? onda * 10 : mov === 'gira' ? i * 30 : 0,
        escala: mov === 'pulsa' ? 0.9 + onda * 0.1 : mov === 'gira' ? 0.7 : 1
      })
      await sharp(svg).png().toFile(path.join(pasta, `${String(i).padStart(2, '0')}.png`))
    }
    const saida = path.join(pasta, 'a.webp')
    await correr(FFMPEG(), ['-v', 'error', '-framerate', '10', '-i', path.join(pasta, '%02d.png'), '-c:v', 'libwebp_anim', '-loop', '0', '-q:v', '60', saida], { timeout: 60000 })
    return enviarFig(ctx, fs.readFileSync(saida))
  })
}

async function quadroCitacao(ctx, texto) {
  const autor = ctx.info?.quotedMessage ? ctx.info.participant : ctx.eu
  const nome = autor === ctx.eu ? (ctx.m.pushName || 'Utilizador') : `+${String(autor).split(/[:@]/)[0]}`
  const linhas = partir(texto.slice(0, 280), 24)
  const altura = 90 + linhas.length * 36
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="${altura}"><rect x="96" width="416" height="${altura}" rx="28" fill="#1f2c34"/>
<g font-family="DejaVu Sans, Arial, sans-serif"><text x="120" y="42" font-size="24" font-weight="bold" fill="#53bdeb">${escapar(nome.slice(0, 26))}</text>
${linhas.map((l, i) => `<text x="120" y="${86 + i * 36}" font-size="26" fill="#fff">${escapar(l)}</text>`).join('')}</g></svg>`
  const camadas = []
  const url = await ctx.sock.profilePictureUrl(autor, 'image').catch(() => null)
  if (url) {
    const foto = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(10000) })).arrayBuffer())
    const redonda = await sharp(foto).resize(80, 80).composite([{ input: Buffer.from('<svg width="80" height="80"><circle cx="40" cy="40" r="40"/></svg>'), blend: 'dest-in' }]).png().toBuffer()
    camadas.push({ input: redonda, left: 6, top: 6 })
  }
  const base = await sharp(Buffer.from(svg)).png().toBuffer()
  const png = await sharp(base).composite(camadas).png().toBuffer()
  return enviarFig(ctx, await paraSticker(png))
}

// ---------- Packs por tema (imagens da pesquisa do Pinterest) ----------
const TEMAS = {
  figu_emoji: 'figurinhas emoji engraçado', figu_flork: 'flork meme sticker', figu_coreana: 'figurinhas coreanas fofas', figu_bebe: 'figurinhas de bebê engraçado',
  figu_animais: 'meme animais engraçados', figu_desenho: 'sticker desenho animado fofo', figu_raiva: 'meme raiva', figu_engracadas: 'figurinhas engraçadas',
  figu_roblox: 'roblox meme', figu_anime: 'anime sticker', figu_ale: 'figurinhas aleatórias', figu_memes: 'memes para figurinhas'
}

async function pack(ctx, termo, quantas) {
  const itens = await pesquisar(termo, 'image', 40)
  if (!itens.length) return ctx.erro('Nenhum resultado para esse tema.')
  const escolhidos = itens.sort(() => Math.random() - 0.5).slice(0, quantas)
  let enviadas = 0
  for (const { imagem } of escolhidos) {
    try {
      const r = await fetch(imagem, { signal: AbortSignal.timeout(15000) })
      await enviarFig(ctx, await paraSticker(Buffer.from(await r.arrayBuffer())))
      enviadas++
    } catch (e) { console.error('[pack]', e.message) }
  }
  if (!enviadas) return ctx.erro('Não consegui criar figurinhas dessa imagem.')
}

const PEDIDOS = ['getsticker', 'stickersearch', 'stickerfind']

export async function executar(ctx) {
  const { cmd, responder, erro } = ctx
  const p = ctx.prefixoUsado || '/'
  const texto = ctx.resto.trim().replace(/^["“](.*)["”]$/s, '$1')
  const citado = () => { const q = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null; return q?.conversation || q?.extendedTextMessage?.text || '' }
  const frase = (texto || citado()).trim().slice(0, 200)
  const attp = /^attp(\d{1,2})?$/.exec(cmd)
  const conhecido = attp || TEMAS[cmd] || PEDIDOS.includes(cmd)
    || ['ttp', 'brat', 'qc', 'figurinhas', 'rename', 'take', 'rgtake', 'rntake', 'fsticker', 'togif', 'dlsticker', 'stickerdownload'].includes(cmd)
  if (!conhecido) return false

  try {
    if (attp || ['ttp', 'brat', 'qc'].includes(cmd)) {
      if (!frase) await responder(caixa(cmd, `Escreve ${p}${cmd} e o texto.`))
      else if (attp) {
        const n = Number(attp[1] || 1) - 1
        if (!ESTILOS[n]) await erro('Usa attp de 1 a 15.')
        else await animado(ctx, frase, n)
      } else if (cmd === 'qc') await quadroCitacao(ctx, frase)
      else await enviarFig(ctx, await sharp(svgTexto(cmd === 'brat' ? frase.toLowerCase() : frase,
        cmd === 'brat' ? { cor: '#000', contorno: 'none', fundo: '#fff' } : {})).webp().toBuffer())
    } else if (TEMAS[cmd]) await pack(ctx, TEMAS[cmd], 5)
    else if (cmd === 'figurinhas') await pack(ctx, TEMAS.figu_ale, Math.min(10, Math.max(1, parseInt(texto, 10) || 5)))
    else if (PEDIDOS.includes(cmd)) {
      if (!texto) await responder(caixa(cmd, `Escreve ${p}${cmd} e o tema.`))
      else await pack(ctx, `${texto} sticker`, 5)
    } else if (cmd === 'rgtake' || cmd === 'rntake') {
      const [nome, autor] = texto.split('|').map(x => x?.trim())
      prefs.packs ||= {}
      if (nome) prefs.packs[ctx.eu] = { pack: nome, autor: autor || ctx.m.pushName || cfg.donoNome }
      else if (cmd === 'rntake') delete prefs.packs[ctx.eu]
      else { await responder(caixa(cmd, `Usa ${p}rgtake nome do pack | autor`)); return true }
      salvarPrefs()
      await responder(sucesso(nome ? 'O teu pack foi guardado.' : 'O teu pack voltou ao padrão.'))
    } else {
      const tipos = cmd === 'fsticker' ? ['imageMessage'] : ['stickerMessage']
      const media = await mediaCitada(ctx, tipos)
      if (!media) await erro(cmd === 'fsticker' ? 'Marca uma imagem.' : 'Marca uma figurinha.')
      else if (cmd === 'fsticker') await enviarFig(ctx, await sharp(media.buffer).resize(512, 512, { fit: 'fill' }).webp().toBuffer())
      else if (cmd === 'rename' || cmd === 'take') {
        const meu = prefs.packs?.[ctx.eu] || {}
        const [nome, autor] = texto.split('|').map(x => x?.trim())
        const nova = await marcarPack(media.buffer, nome || meu.pack || ctx.m.pushName, autor || meu.autor || ctx.m.pushName)
        await ctx.sock.sendMessage(ctx.jid, { sticker: nova }, { quoted: ctx.m })
      } else if (cmd === 'togif') {
        if (!media.conteudo.isAnimated) await erro('Marca uma figurinha animada.')
        else await comPasta(async pasta => {
          const gif = path.join(pasta, 'a.gif')
          const mp4 = path.join(pasta, 'a.mp4')
          await sharp(media.buffer, { animated: true }).gif().toFile(gif)
          await correr(FFMPEG(), ['-v', 'error', '-i', gif, '-movflags', '+faststart', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', mp4], { timeout: 60000 })
          await ctx.sock.sendMessage(ctx.jid, { video: fs.readFileSync(mp4), gifPlayback: true }, { quoted: ctx.m })
        })
      } else {
        await ctx.sock.sendMessage(ctx.jid, { document: media.buffer, mimetype: 'image/webp', fileName: 'figurinha.webp' }, { quoted: ctx.m })
      }
    }
  } catch (e) {
    console.error(`[${cmd}]`, e.message)
    await erro(`Não consegui criar a figurinha: ${e.message}`)
  }
  return true
}
