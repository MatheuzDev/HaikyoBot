// Gera um código Pix "copia e cola" (BR Code / EMV) estático, sem precisar de rede.
// Segue a especificação do Banco Central (EMVCo): cada campo é ID(2) + tamanho(2) + valor.
const campo = (id, valor) => `${id}${String(valor.length).padStart(2, '0')}${valor}`

// CRC-16/CCITT-FALSE, exigido no fim do código Pix.
function crc16(str) {
  let crc = 0xFFFF
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1)
      crc &= 0xFFFF
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const semAcentos = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const limpar = (t, max) => semAcentos(t).replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, max) || '-'

/**
 * Gera o payload Pix copia-e-cola.
 * chave: chave Pix (email, telefone +55DDDNÚMERO, CPF/CNPJ só dígitos, ou chave aleatória).
 * nome: nome do recebedor (até 25 caracteres, sem acentos).
 * cidade: cidade do recebedor (até 15 caracteres, sem acentos).
 * valor: número em reais (opcional; sem valor, quem paga escolhe o montante).
 * txid: identificador curto (opcional, só letras/números, até 25 caracteres).
 */
export function gerarCopiaECola({ chave, nome, cidade, valor, txid }) {
  if (!chave) throw new Error('Falta a chave Pix (define PIX_CHAVE no .env).')
  const merchantAccount = campo('00', 'br.gov.bcb.pix') + campo('01', chave)
  const valorStr = valor ? Number(valor).toFixed(2) : ''
  const partes = [
    campo('00', '01'),
    campo('26', merchantAccount),
    campo('52', '0000'),
    campo('53', '986'),
    ...(valorStr ? [campo('54', valorStr)] : []),
    campo('58', 'BR'),
    campo('59', limpar(nome || 'RECEBEDOR', 25)),
    campo('60', limpar(cidade || 'MAPUTO', 15)),
    campo('62', campo('05', limpar(txid || '***', 25))),
  ]
  const semCRC = partes.join('') + '6304'
  return semCRC + crc16(semCRC)
}
