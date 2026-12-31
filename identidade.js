// Resposta fixa para "quem te criou": não depende do modelo nem de chaves.
import cfg from './config.js'
import { enviar } from './visual.js'
import { caixaCrua } from './estilo.js'

const PERGUNTA = /quem\s+(é\s+que\s+)?(te|vos)\s+(criou|fez|programou|desenvolveu|construiu)|quem\s+(é|e|foi)\s+(o\s+)?(teu|seu)\s+(criador|dono|desenvolvedor|programador)|who\s+(made|created|built)\s+(you|u)\b/i

export const perguntaCriador = t => PERGUNTA.test(String(t))

export const responderCriador = ctx => enviar(ctx.sock, ctx.jid, ctx.m, caixaCrua('Mistério', [
  'A mente por trás da minha criação é um mistério… 🤍',
  'Se queres saber mais, clica no botão abaixo, entra no meu site e deixa um like. Depois digo-te uma mensagem. 🪷',
  '— Big dev </>'
]), { botao: { texto: '🪷 Entrar no site', url: cfg.site } })
