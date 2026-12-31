export const TIPOS = {
  antiaudio: ['audioMessage'],
  antiimg: ['imageMessage'],
  antivideo: ['videoMessage'],
  antidoc: ['documentMessage'],
  anticontato: ['contactMessage', 'contactsArrayMessage'],
  antipoll: ['pollCreationMessage', 'pollCreationMessageV2', 'pollCreationMessageV3'],
  antievent: ['eventMessage'],
  antisticker: ['stickerMessage'],
  antiloc: ['locationMessage'],
  antiliveloc: ['liveLocationMessage'],
  anticatalogo: ['productMessage', 'orderMessage'],
  antipayment: ['sendPaymentMessage', 'requestPaymentMessage'],
  antistatus: ['groupStatusMessage', 'groupStatusMentionMessage']
}

export const AUTOMACOES = [
  ...Object.keys(TIPOS),
  'antilinkgp',
  'antilinkhard',
  'antitodos',
  'antiflood',
  'antirepeat',
  'antitag',
  'antichannel',
  'antiviewonce',
  'autorevelar',
  'antidelete',
  'autodown',
  'bemvindo'
]
