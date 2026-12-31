export const ACOES = {
  abraco: 'deu um abraço em',
  beijo: 'deu um beijo em',
  carinho: 'fez carinho em',
  chute: 'deu um chute em',
  soco: 'deu um soco em',
  tapa: 'deu um tapa em',
  morder: 'mordeu',
  matar: 'eliminou (a brincar)'
}

export const FICHAS = [
  'lindo', 'linda', 'gostoso', 'gostosa', 'gado', 'corno', 'otaku',
  'sigma', 'beta', 'louco', 'louca', 'feio', 'fiel', 'sortudo'
]

export const DOWNLOADS = {
  play: 'audio',
  ytmp3: 'audio',
  ytmp4: 'video',
  dl: 'auto',
  tiktok: 'auto',
  ttkvid: 'video',
  ttkaud: 'audio',
  fbdl: 'auto',
  ig: 'auto',
  pinterest: 'auto'
}

export const menus = {
  SISTEMA: [
    ['menu', 'menu principal'],
    ['botoes on/off', 'liga ou desliga os botões'],
    ['painel', 'estado das automações do grupo'],
    ['ping', 'latência, memória e uptime'],
    ['info', 'ficha do bot'],
    ['site', 'abre o site oficial Hɑɪƙყø'],
    ['id', 'teus identificadores'],
    ['dono', 'contacto do dono'],
    ['listacmd', 'lista rápida de comandos'],
    ['atalhos', 'nomes curtos dos comandos'],
    ['devchat <pedido>', 'desenvolve através do chat do Base44 (só o dono)']
  ],
  REVELAÇÃO: [
    ['revelar', 'revela a visualização única marcada'],
    ['revelar dm', 'envia a revelação no teu privado'],
    ['autorevelar on/off', 'revela sozinho no grupo'],
    ['antidelete on/off', 'devolve as mensagens apagadas'],
    ['antiviewonce on/off', 'apaga visualizações únicas']
  ],
  DOWNLOADS: [
    ['play <nome>', 'procura e envia o áudio'],
    ['dl <link>', 'deteta a plataforma e entrega'],
    ['ytmp3 / ytmp4', 'YouTube em áudio ou vídeo'],
    ['tiktok / ttkaud', 'TikTok em vídeo ou áudio'],
    ['fbdl / ig / pinterest', 'Facebook, Instagram e Pinterest'],
    ['autodown on/off', 'basta o link, sem comando']
  ],
  GRUPO: [
    ['ban / promover / rebaixar', 'age sobre o membro marcado'],
    ['marcar <texto>', 'aviso com todos marcados'],
    ['advertir', 'três avisos e o membro sai'],
    ['mute / desmute', 'calar ou libertar um membro'],
    ['linkgp / revoke', 'link do grupo e redefinição'],
    ['fechar / abrir', 'só admins ou todos falam'],
    ['admins', 'lista de administradores'],
    ['antilink on/off', 'remove convites e links'],
    ['bemvindo on/off', 'boas-vindas com foto'],
    ['setbv / setsaiu', 'texto de entrada e saída'],
    ['setbv1 / setbv2', 'fundo do cartaz de entrada (responde a uma imagem)'],
    ['setsaiu1 / setsaiu2', 'fundo do cartaz de saída (responde a uma imagem)'],
    ['adeus1 / adeus2', 'testa o cartaz de saída sem ninguém sair']
  ],
  'INTELIGÊNCIA ARTIFICIAL': [
    ['nemotron / mistral / muse / luna', 'seleciona um modelo disponível no UnoRouter'],
    ['claude / claudecode / gpt / minimax', 'conversa, programação e análise'],
    ['qwen / hy4 / kimi / deepseek', 'modelos adicionais do catálogo'],
    ['gemini', 'Google Gemini API'],
    ['imagem <descrição>', 'gera imagem com Cloudflare Workers AI']
  ],
  FIGURINHAS: [
    ['sticker / spack', 'imagem ou vídeo em figurinha'],
    ['toimg', 'figurinha em imagem']
  ],
  DIVERSÃO: [
    ['abraco / beijo / tapa', 'interações com o membro marcado'],
    ['casal', 'sorteia um casal do grupo'],
    ['perfil', 'ficha divertida de um membro']
  ],
  ALUGUER: [
    ['alugar', 'planos e pagamento Pix para usar o bot']
  ],
  DONO: [
    ['setprefix / addprefix', 'gestão de prefixos'],
    ['delprefix / multiprefix', 'remover ou alternar prefixos'],
    ['dmsg', 'apaga a mensagem marcada'],
    ['reiniciar', 'reinicia o processo do bot']
  ]
}

// Catálogo ampliado: os comandos de plataforma ficam agrupados por função.
import { menusCatalogo } from './catalogo.js'
Object.assign(menus, menusCatalogo)
