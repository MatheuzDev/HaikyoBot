import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { caixa, caixaCrua, linha } from '../estilo.js'
import { grupoSeguro, prefixo, prefixosAtivos } from '../estado.js'
import { baixarKaisen, kaisenAtivo } from './kaisen.js'
import { cartaoAudio, cartaoVideo } from '../cartoes.js'

const correr = promisify(execFile)
const LIMITE_AUDIO = 15 * 1024 * 1024
const LIMITE_VIDEO = 60 * 1024 * 1024
const ESPERA = 300000

// Compara o domínio do link (antes, "x.com" apanhava netflix.com, dropbox.com, etc.).
const PLATAFORMAS = [
  { nome: 'YouTube', dominios: ['youtube.com', 'youtu.be'] },
  { nome: 'TikTok', dominios: ['tiktok.com'] },
  { nome: 'Facebook', dominios: ['facebook.com', 'fb.watch'] },
  { nome: 'Instagram', dominios: ['instagram.com'] },
  { nome: 'Pinterest', dominios: ['pinterest.com', 'pinterest.pt', 'pin.it'] },
  { nome: 'X', dominios: ['twitter.com', 'x.com'] },
  { nome: 'SoundCloud', dominios: ['soundcloud.com'] }
]

const recentes = new Map()

const plataformaDe = link => {
  let host
  try { host = new URL(link).hostname.toLowerCase() } catch { return undefined }
  return PLATAFORMAS.find(p => p.dominios.some(d => host === d || host.endsWith(`.${d}`)))
}

export const linkEm = texto => (String(texto).match(/https?:\/\/[^\s<>"']+/gi) || [])
  .map(l => l.replace(/[),.;!?]+$/, ''))
  .find(l => plataformaDe(l))

export async function baixar(origem, modo) {
  // KAISEN primeiro (só links diretos); se falhar, cai para o yt-dlp.
  if (kaisenAtivo() && /^https?:\/\//i.test(origem)) {
    try {
      return await baixarKaisen(origem, modo)
    } catch (e) {
      console.log('[KAISEN] fallback yt-dlp:', e.message)
    }
  }
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'haimya-'))
  const molde = path.join(pasta, '%(title).70s.%(ext)s')
  const base = ['--no-playlist', '--no-warnings', '--no-mtime', '--restrict-filenames', '-o', molde]
  const args = modo === 'audio'
    ? ['-x', '--audio-format', 'mp3', '--audio-quality', '5', ...base, origem]
    : ['-f', 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/b[ext=mp4]/b',
      '--merge-output-format', 'mp4', ...base, origem]

  try {
    await correr('yt-dlp', args, { timeout: ESPERA, maxBuffer: 30 * 1024 * 1024 })
  } catch (e) {
    fs.rmSync(pasta, { recursive: true, force: true })
    if (e.code === 'ENOENT') throw new Error('O yt-dlp não está instalado no servidor.')
    throw new Error('A plataforma recusou o pedido ou o link não tem media disponível.')
  }

  const ficheiros = fs.readdirSync(pasta)
    .map(f => path.join(pasta, f))
    .filter(f => fs.statSync(f).isFile())
  if (!ficheiros.length) {
    fs.rmSync(pasta, { recursive: true, force: true })
    throw new Error('Não encontrei media nesse link.')
  }
  const ficheiro = ficheiros.sort((a, z) => fs.statSync(z).size - fs.statSync(a).size)[0]
  return { ficheiro, pasta, titulo: path.basename(ficheiro, path.extname(ficheiro)).replace(/[_-]/g, ' ') }
}

// Limite do WhatsApp para envio normal de vídeo. Acima disto, o vídeo é comprimido.
const LIMITE_WA = 16 * 1024 * 1024

const mb = bytes => `${(bytes / 1048576).toFixed(1)} MB`

// Reduz para 480p com H.264 até caber no limite do WhatsApp (ffmpeg local, FFMPEG_PATH opcional).
export async function comprimirVideo(ficheiro) {
  const saida = ficheiro.replace(/\.mp4$/i, '') + '-leve.mp4'
  const args = ['-y', '-i', ficheiro, '-vf', 'scale=-2:480', '-c:v', 'libx264', '-preset', 'veryfast',
    '-crf', '30', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', saida]
  await correr(process.env.FFMPEG_PATH || 'ffmpeg', args, { timeout: ESPERA, maxBuffer: 10 * 1024 * 1024 })
  return saida
}

async function enviar(sock, ctx, resultado, modo) {
  try {
    let ficheiro = resultado.ficheiro
    if (modo !== 'audio' && fs.statSync(ficheiro).size > LIMITE_WA) {
      ficheiro = await comprimirVideo(ficheiro).catch(e => {
        throw new Error(`Não consegui comprimir o vídeo (${e.message}).`)
      })
    }
    const tamanho = fs.statSync(ficheiro).size
    const limite = modo === 'audio' ? LIMITE_AUDIO : LIMITE_WA
    if (tamanho > limite) {
      throw new Error(`O vídeo continua com ${mb(tamanho)} depois de comprimido (limite ${mb(limite)}). Tenta um vídeo mais curto.`)
    }
    const titulo = resultado.titulo
    const corpo = modo === 'audio'
      ? { audio: fs.readFileSync(ficheiro), mimetype: 'audio/mpeg', fileName: `${titulo}.mp3`, contextInfo: cartaoAudio() }
      : {
        video: fs.readFileSync(ficheiro),
        mimetype: 'video/mp4',
        contextInfo: cartaoVideo(titulo),
        caption: caixaCrua('Download concluído', linha('Título', titulo), linha('Tamanho', mb(tamanho)))
      }
    await sock.sendMessage(ctx.jid, corpo) // sem quoted: substituiria o cartão
  } finally {
    fs.rmSync(resultado.pasta, { recursive: true, force: true })
  }
}

async function descarregar(sock, ctx, origem, modo) {
  await sock.sendMessage(ctx.jid, { react: { text: '🤍', key: ctx.m.key } }).catch(() => {})
  try {
    await enviar(sock, ctx, await baixar(origem, modo), modo)
  } catch (e) {
    await ctx.erro(e.message)
  }
}

// Metadados do primeiro resultado (yt-dlp), para mostrar a caixa do play.
async function metadadosYt(origem) {
  const { stdout } = await correr('yt-dlp', ['--dump-json', '--no-playlist', '--no-warnings', origem],
    { timeout: 60000, maxBuffer: 8 * 1024 * 1024 })
  return JSON.parse(stdout.split('\n')[0])
}

const formatarDuracao = seg => {
  const n = Number(seg)
  if (!n) return '—'
  return `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
}

const formatarViews = v => {
  const n = Number(v)
  if (!n) return '—'
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`
  return String(n)
}

export async function executar(ctx) {
  const { sock, cmd, args, responder } = ctx

  if (['play','song','music','mp3','spotify','spotdl','soundcloud','sc','saavn','jiosaavn','ytmusic','songsearch','musicsearch'].includes(cmd) && !linkEm(args.join(' '))) {
    const termo = args.join(' ').trim()
    if (!termo) {
      await responder(caixa('Play', `Escreve ${prefixo()}${cmd} e o nome da música.`))
      return true
    }
    const info = await metadadosYt(`ytsearch1:${termo}`).catch(() => null)
    if (info) {
      await responder(caixaCrua('Play Music',
        linha('Título', info.title || termo),
        linha('Canal', info.uploader || info.channel || '—'),
        linha('Duração', formatarDuracao(info.duration)),
        linha('Views', formatarViews(info.view_count)),
        linha('Link', info.webpage_url || '—'),
        '',
        'A enviar o áudio...'), { cartao: cartaoAudio() })
    } else {
      await responder(caixa('Play Music', `A procurar: ${termo}`))
    }
    await descarregar(sock, ctx, `ytsearch1:${termo}`, 'audio')
    return true
  }

  const modoPedido = { dlaudio: 'audio', dlvideo: 'video', ytmp3: 'audio', ttkaud: 'audio', ytmp4: 'video', ttkvid: 'video', ytdl: 'video', mp3: 'audio', mp4: 'video', audio: 'audio', video: 'video', spotify: 'audio', spotdl: 'audio', soundcloud: 'audio', sc: 'audio', saavn: 'audio', jiosaavn: 'audio' }[cmd] || 'auto'
  const link = linkEm(args.join(' '))
  if (!link) {
    await responder(caixa(cmd.toUpperCase(), `Escreve ${prefixo()}${cmd} e o link.`, 'Plataformas: YouTube, TikTok, Facebook, Instagram, Pinterest, X, SoundCloud.'))
    return true
  }

  const plataforma = plataformaDe(link)
  // Link sem formato escolhido: pergunta com botões Áudio / Vídeo.
  if (modoPedido === 'auto' && plataforma?.nome !== 'SoundCloud') {
    const p = prefixo()
    await responder(caixa('Download', linha('Plataforma', plataforma?.nome || '—'), linha('Link', link), 'Escolhe o formato:'), {
      botoes: [
        { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '🎧 Áudio', id: `${p}dlaudio ${link}` }) },
        { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '🎥 Vídeo', id: `${p}dlvideo ${link}` }) }
      ]
    })
    return true
  }

  const modo = modoPedido === 'auto'
    ? (plataforma?.nome === 'SoundCloud' ? 'audio' : 'video')
    : modoPedido

  await descarregar(sock, ctx, link, modo)
  return true
}

export async function autoDownload(ctx) {
  const { sock, texto, jid, grupo, m } = ctx
  if (!grupo) return false
  const config = grupoSeguro(jid)
  if (!config?.on.autodown) return false
  if (prefixosAtivos().some(p => texto.startsWith(p))) return false

  const link = linkEm(texto)
  if (!link) return false

  const agora = Date.now()
  for (const [chave, hora] of recentes) if (agora - hora > 120000) recentes.delete(chave)
  if (recentes.has(link)) return false
  recentes.set(link, agora)

  const modo = plataformaDe(link)?.nome === 'SoundCloud' ? 'audio' : 'video'
  await descarregar(sock, { ...ctx, m }, link, modo)
  return true
}
