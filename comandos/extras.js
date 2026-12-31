import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { downloadMediaMessage } from 'baileys'
import pino from 'pino'
import { caixa, caixaCrua, sucesso, aviso } from '../estilo.js'
import { grupo, salvarGrupos } from '../estado.js'
import { desembrulhar, mencao } from '../util.js'
import { AUTOMACOES } from '../tipos.js'

const correr = promisify(execFile)
const logger = pino({ level: 'silent' })
const FILTRO = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=rgba'

async function mediaDe(ctx, tipo) {
  const interna = desembrulhar(ctx.msg)
  const citada = ctx.info?.quotedMessage ? desembrulhar(ctx.info.quotedMessage) : null
  const fonte = interna[tipo]
    ? { message: interna, id: ctx.m.key.id, participant: ctx.m.key.participant }
    : citada?.[tipo]
      ? { message: citada, id: ctx.info.stanzaId, participant: ctx.info.participant }
      : null
  if (!fonte) return null
  return downloadMediaMessage(
    { key: { remoteJid: ctx.jid, id: fonte.id, participant: fonte.participant, fromMe: false }, message: fonte.message },
    'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage }
  )
}

export async function executar(ctx) {
  const { sock, cmd, args, responder, erro, grupo: ehGrupo, admin, dono, alvo, meta } = ctx

  if (cmd === 'sticker' || cmd === 'spack' || cmd === 'tosticker') {
    const imagem = await mediaDe(ctx, 'imageMessage')
    const video = imagem ? null : await mediaDe(ctx, 'videoMessage')
    if (!imagem && !video) {
      await erro('Marca uma imagem ou um vídeo.')
      return true
    }
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'stk-'))
    try {
      const entrada = path.join(pasta, 'entrada')
      fs.writeFileSync(entrada, imagem || video)
      const saida = path.join(pasta, 'figurinha.webp')
      const filtros = imagem
        ? ['-vf', FILTRO, '-frames:v', '1', '-c:v', 'libwebp', '-q:v', '60']
        : ['-t', '6', '-vf', `fps=12,${FILTRO}`, '-c:v', 'libwebp', '-loop', '0', '-an', '-q:v', '50']
      await correr('ffmpeg', ['-v', 'error', '-i', entrada, ...filtros, saida], { timeout: 120000 })
      await sock.sendMessage(ctx.jid, { sticker: fs.readFileSync(saida) }, { quoted: ctx.m })
    } catch (e) {
      console.error('[sticker]', e.message)
      await erro('Não consegui criar a figurinha.')
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true })
    }
    return true
  }

  if (cmd === 'toimg') {
    const figurinha = await mediaDe(ctx, 'stickerMessage')
    if (!figurinha) {
      await erro('Marca uma figurinha.')
      return true
    }
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'img-'))
    try {
      const entrada = path.join(pasta, 'entrada')
      fs.writeFileSync(entrada, figurinha)
      const saida = path.join(pasta, 'imagem.png')
      await correr('ffmpeg', ['-v', 'error', '-i', entrada, '-frames:v', '1', saida], { timeout: 120000 })
      await sock.sendMessage(ctx.jid, { image: fs.readFileSync(saida) }, { quoted: ctx.m })
    } catch (e) {
      console.error('[toimg]', e.message)
      await erro('Não consegui converter a figurinha.')
    } finally {
      fs.rmSync(pasta, { recursive: true, force: true })
    }
    return true
  }

  const exigeAdmin = ['setbv', 'setsaiu', 'artag', 'advertir', 'mute', 'desmute', ...AUTOMACOES]
  if (!exigeAdmin.includes(cmd)) return false

  if (!ehGrupo) {
    await erro('Este comando só funciona em grupos.')
    return true
  }
  if (!admin && !dono) {
    await erro('Apenas administradores têm acesso a este comando.')
    return true
  }

  const config = grupo(ctx.jid)

  if (cmd === 'setbv' || cmd === 'setsaiu') {
    const texto = ctx.resto.trim()
    if (!texto) {
      await erro(`Escreve ${cmd} e o texto. Usa @user para marcar o membro.`)
      return true
    }
    config[cmd === 'setbv' ? 'bv' : 'saiu'] = texto
    salvarGrupos()
    await responder(sucesso('Texto guardado.'))
    return true
  }

  if (cmd === 'artag') {
    const ids = meta?.participants?.map(p => p.id) || []
    await responder(caixaCrua(meta?.subject || 'Aviso', ctx.resto || '—'), { mentions: ids })
    return true
  }

  if (cmd === 'mute' || cmd === 'desmute') {
    if (!alvo) {
      await erro('Marca o membro.')
      return true
    }
    const lista = config.mute || []
    const silenciado = lista.includes(alvo)
    if (cmd === 'mute' ? silenciado : !silenciado) {
      await erro(cmd === 'mute' ? 'Esse membro já está silenciado.' : 'Esse membro não está silenciado.')
      return true
    }
    config.mute = cmd === 'mute' ? [...lista, alvo] : lista.filter(i => i !== alvo)
    salvarGrupos()
    await responder(sucesso(`${mencao(alvo)} — ${cmd === 'mute' ? 'silenciado' : 'libertado'}.`), { mentions: [alvo] })
    return true
  }

  if (cmd === 'advertir') {
    config.adv ||= {}
    if (!alvo) {
      await erro('Marca o membro.')
      return true
    }
    const total = (config.adv[alvo] || 0) + 1
    config.adv[alvo] = total
    salvarGrupos()
    await responder(caixa('Advertência', `${mencao(alvo)}`, `Total: ${total}/3`), { mentions: [alvo] })
    if (total >= 3) {
      await sock.groupParticipantsUpdate(ctx.jid, [alvo], 'remove').catch(() => {})
      delete config.adv[alvo]
      salvarGrupos()
    }
    return true
  }

  const valor = (args[0] || '').toLowerCase()
  const anterior = !!config.on[cmd]
  config.on[cmd] = valor === 'on' ? true : valor === 'off' ? false : !anterior
  salvarGrupos()
  await responder(sucesso(`${cmd}: ${config.on[cmd] ? 'ativado' : 'desativado'}`))
  return true
}
