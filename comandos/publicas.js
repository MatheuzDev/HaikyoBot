// Comandos com APIs públicas (sem a Zone): App Store (iTunes), letra (LRCLIB), TikTok (tikwm),
// reconhecimento de música (AudD, com chave) e playlist (yt-dlp, sem API).
import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { execFile } from 'child_process'
import { promisify } from 'util'
import * as baileys from 'baileys'
import pino from 'pino'
import { caixa, caixaCrua, aviso, falha } from '../estilo.js'
import { desembrulhar } from '../util.js'
import { baixar, comprimirVideo } from './media.js'
import * as pinterest from './pinterest.js'
import * as manga from './manga.js'
import { cartaoAudio, cartaoVideo } from '../cartoes.js'

const correr = promisify(execFile)
const logger = pino({ level: 'silent' })
const LIMITE_WA = 16 * 1024 * 1024
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

const semArgumento = (ctx, exemplo) => ctx.responder(caixa(ctx.cmd, `Escreve ${ctx.prefixoUsado || '/'}${ctx.cmd} ${exemplo}.`))

// ---------- App Store (iTunes Search API, sem chave) ----------
async function appstore(ctx) {
  const termo = ctx.args.join(' ').trim()
  if (!termo) return semArgumento(ctx, 'Free Fire')
  const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(termo)}&entity=software&limit=1&country=us`,
    { signal: AbortSignal.timeout(15000) })
  const j = await r.json()
  const app = j.results?.[0]
  if (!app) return ctx.responder(caixa('App Store', `Nenhum app encontrado para: ${termo}`))
  const preco = app.price ? `${app.price} ${app.currency || ''}`.trim() : 'Grátis'
  const texto = caixaCrua('App Store',
    `NOME: ${app.trackName}`,
    `DESENVOLVEDOR: ${app.artistName}`,
    `PREÇO: ${preco}`,
    `AVALIAÇÃO: ${app.averageUserRating?.toFixed?.(1) ?? '—'} (${app.userRatingCount ?? 0})`,
    `VERSÃO: ${app.version || '—'} · ${app.fileSizeBytes ? (app.fileSizeBytes / 1048576).toFixed(0) + ' MB' : '—'}`,
    `LINK: ${app.trackViewUrl}`)
  if (app.artworkUrl512) {
    return ctx.sock.sendMessage(ctx.jid, { image: { url: app.artworkUrl512 }, caption: texto }, { quoted: ctx.m })
  }
  return ctx.responder(texto)
}

// ---------- Letra (LRCLIB, sem chave) ----------
async function letra(ctx) {
  let termo = ctx.args.join(' ').trim()
  const info = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  if (!termo && info) termo = (info.conversation || info.extendedTextMessage?.text || '').trim()
  if (!termo) return semArgumento(ctx, 'Tek It')
  const r = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(termo)}`, { signal: AbortSignal.timeout(15000) })
  const lista = await r.json()
  const achado = Array.isArray(lista) ? lista.find(x => x.plainLyrics) : null
  if (!achado) return ctx.responder(caixa('Letra', `Não encontrei a letra de: ${termo}`))
  const corpo = achado.plainLyrics.length > 3200 ? achado.plainLyrics.slice(0, 3200) + '\n…' : achado.plainLyrics
  return ctx.responder(caixaCrua('Letra',
    `TÍTULO: ${achado.trackName}`,
    `ARTISTA: ${achado.artistName}`,
    `ÁLBUM: ${achado.albumName || '—'}`,
    corpo), { cartao: cartaoAudio() })
}

// ---------- TikTok (tikwm, sem chave; sem marca de água) ----------
async function tiktok(ctx) {
  const link = ctx.args.find(a => /tiktok\.com/i.test(a))
  if (!link) return semArgumento(ctx, 'https://vm.tiktok.com/...')
  const r = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(link)}`, { signal: AbortSignal.timeout(30000) })
  const j = await r.json()
  const d = j.data
  if (j.code !== 0 || !d?.play) return ctx.responder(caixa('TikTok', 'Não consegui obter o vídeo desse link.'))
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'tiktok-'))
  try {
    let ficheiro = path.join(pasta, 'video.mp4')
    const v = await fetch(d.play, { signal: AbortSignal.timeout(120000) })
    fs.writeFileSync(ficheiro, Buffer.from(await v.arrayBuffer()))
    if (fs.statSync(ficheiro).size > LIMITE_WA) ficheiro = await comprimirVideo(ficheiro)
    if (fs.statSync(ficheiro).size > LIMITE_WA) return ctx.erro('O vídeo é grande demais mesmo comprimido.')
    return ctx.sock.sendMessage(ctx.jid, {
      video: fs.readFileSync(ficheiro),
      mimetype: 'video/mp4',
      contextInfo: cartaoVideo('TikTok'),
      caption: caixaCrua('TikTok', `AUTOR: ${d.author?.nickname || '—'}`, `TÍTULO: ${d.title || '—'}`)
    })
  } finally {
    fs.rmSync(pasta, { recursive: true, force: true })
  }
}

// ---------- Reconhecer música (AudD, precisa de AUDD_API_KEY) ----------
async function shazam(ctx) {
  const key = process.env.AUDD_API_KEY
  if (!key) return ctx.erro('Falta a variável AUDD_API_KEY no .env.')
  const info = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  const alvo = info?.audioMessage || info?.videoMessage
  if (!alvo) return ctx.responder(caixa('Reconhecer música', `Responde a um áudio ou vídeo com ${ctx.prefixoUsado || '/'}${ctx.cmd}.`))
  const buffer = await baileys.downloadMediaMessage(
    { key: { remoteJid: ctx.jid, id: ctx.info.stanzaId, participant: ctx.info.participant }, message: info },
    'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage })
  const form = new FormData()
  form.append('api_token', key)
  form.append('file', new Blob([buffer], { type: 'audio/mpeg' }), 'audio.mp3')
  form.append('return', 'apple_music,spotify')
  const r = await fetch('https://api.audd.io/', { method: 'POST', body: form, signal: AbortSignal.timeout(60000) })
  const j = await r.json()
  if (j.status !== 'success' || !j.result) return ctx.responder(caixa('Reconhecer música', 'Não consegui identificar a música.'))
  const m = j.result
  return ctx.responder(caixaCrua('Reconhecer música',
    `TÍTULO: ${m.title}`,
    `ARTISTA: ${m.artist}`,
    `ÁLBUM: ${m.album || '—'}`,
    `LANÇAMENTO: ${m.release_date || '—'}`,
    m.song_link ? `LINK: ${m.song_link}` : ''))
}

// ---------- Playlist (yt-dlp, sem API): envia até N faixas em áudio ----------
const LIMITE_PLAYLIST = 20
async function playlist(ctx) {
  const url = ctx.args.find(a => /^https?:\/\//i.test(a))
  if (!url) return semArgumento(ctx, 'https://youtube.com/playlist?list=...')
  const pedido = Number(ctx.args.find(a => /^\d+$/.test(a))) || 5
  const limite = Math.min(Math.max(pedido, 1), LIMITE_PLAYLIST)
  const { stdout } = await correr('yt-dlp', ['--flat-playlist', '-J', '--playlist-end', String(limite), '--no-warnings', url],
    { timeout: 120000, maxBuffer: 16 * 1024 * 1024 })
  const entradas = (JSON.parse(stdout).entries || []).filter(e => e?.url || e?.id).slice(0, limite)
  if (!entradas.length) return ctx.responder(caixa('Playlist', 'Não encontrei faixas nessa playlist.'))
  await ctx.responder(caixa('Playlist', `A enviar ${entradas.length} faixa(s) em áudio...`))
  let enviadas = 0
  for (const e of entradas) {
    const link = e.url?.startsWith('http') ? e.url : `https://www.youtube.com/watch?v=${e.id}`
    try {
      const { ficheiro, pasta, titulo } = await baixar(link, 'audio')
      try {
        await ctx.sock.sendMessage(ctx.jid, { audio: fs.readFileSync(ficheiro), mimetype: 'audio/mpeg', fileName: `${titulo}.mp3`, contextInfo: cartaoAudio() })
        enviadas++
      } finally {
        fs.rmSync(pasta, { recursive: true, force: true })
      }
    } catch (err) {
      console.log('[playlist] faixa falhou:', e.title || e.id, err.message)
    }
  }
  return ctx.responder(caixa('Playlist', `Enviadas: ${enviadas} de ${entradas.length}.`))
}

// Akinator fica fora: não tem API pública oficial.
const SEM_API = {
  akinator: 'O Akinator não tem API pública oficial; ainda não está disponível.'
}

export async function executar(ctx) {
  const { cmd } = ctx
  const rotas = { appstore, buscarapp: appstore, letra, lyrics: letra, lyric: letra, tiktok: tiktok, tt: tiktok, ttdl: tiktok, shazam, playlist, ytplaylist: playlist }
  if (['pin', 'pinterest'].includes(cmd)) { try { await pinterest.executar(ctx) } catch (e) { await ctx.erro(`Pinterest: ${e.message}`) } return true }
  if (['manga', 'mangá', 'ler', 'capitulo', 'mangacap'].includes(cmd)) { try { await manga.executar(ctx) } catch (e) { await ctx.erro(`Manga: ${e.message}`) } return true }
  if (SEM_API[cmd]) {
    await ctx.responder(caixa(cmd, SEM_API[cmd]))
    return true
  }
  if (!rotas[cmd]) return false
  try {
    await rotas[cmd](ctx)
  } catch (e) {
    console.error(`[${cmd}]`, e.message)
    await ctx.erro(`Não consegui executar ${cmd}: ${e.message}`)
  }
  return true
}
