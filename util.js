export const soDigitos = v => String(v || '').split(/[:@]/)[0].replace(/\D/g, '')

export const desembrulhar = mensagem => {
  let atual = mensagem || {}
  for (let i = 0; i < 6; i++) {
    const proxima = atual.ephemeralMessage?.message
      || atual.viewOnceMessage?.message
      || atual.viewOnceMessageV2?.message
      || atual.viewOnceMessageV2Extension?.message
      || atual.documentWithCaptionMessage?.message
      || atual.editedMessage?.message
      || atual.deviceSentMessage?.message
    if (!proxima) break
    atual = proxima
  }
  return atual
}

export const textoDe = mensagem => {
  const msg = desembrulhar(mensagem)
  const escolha = msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
  if (escolha) {
    try { return String(JSON.parse(escolha).id || '') } catch { return '' }
  }
  return msg.conversation
    || msg.extendedTextMessage?.text
    || msg.imageMessage?.caption
    || msg.videoMessage?.caption
    || msg.documentMessage?.caption
    || msg.buttonsResponseMessage?.selectedButtonId
    || msg.listResponseMessage?.singleSelectReply?.selectedRowId
    || msg.templateButtonReplyMessage?.selectedId
    || ''
}

export const mesmo = (a, b) => {
  if (!a || !b) return false
  if (String(a) === String(b)) return true
  const da = soDigitos(a)
  return da.length > 5 && da === soDigitos(b)
}

export const ehVisualizacaoUnica = mensagem => {
  const m = mensagem || {}
  return !!(m.viewOnceMessage || m.viewOnceMessageV2 || m.viewOnceMessageV2Extension)
}

export const mencao = jid => '@' + String(jid || '').split('@')[0]
