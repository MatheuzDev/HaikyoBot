import { caixa, caixaCrua, sucesso, estilizar } from './estilo.js'
import { PROTECAO_REAL } from './atalhos.js'
import { AUTOMACOES } from './tipos.js'
import { grupo, salvarGrupos } from './estado.js'
import { gerarImagem } from './comandos/ia.js'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { generateWAMessageFromContent } from 'baileys'

const run = promisify(execFile)
const categorias = {
  PESQUISA: ['search','ytsearch','igsearch','tiktoksearch','pinterestsearch','songsearch','musicsearch','videosearch','imagesearch','stickersearch','stickerfind'],
  LOGOS: ['logo','logo3d','logopro','logogaming','logoesports','logobrand','logobusiness','logopersonal','logominimalist','logoluxury','logoneon','logogold','logosilver','logodiamond','logofuturistic','logocorporate','logovintage','logocreative','logomasculine','logofeminine','logomaker','textlogo','nameart','textart','artmaker','covermaker','bannermaker','brandmaker','3dname','stylename','cover','cover3d','gamingcover','graffiticcover','youtubecover','facebookcover','whatsappcover','discordbanner','youtubebanner','profilebanner','teamcover','clancover'],
  STICKER: ['getsticker','dlsticker','stickersearch','stickerfind','stickerdownload','sticker','tosticker','toimg','tourl','ttp','attp'],
  DOWNLOAD: ['mediafire','gdrive','drive','mega','terabox','zippyshare','apk','modapk','document','pdf','image','img','wallpaper','download','dl','igdl','tiktokdl','fbdl','ytdl','twitterdl','redditdl','pinterestdl','snapdl','threadsdl'],
  MUSICA: ['play','song','music','mp3','mp4','audio','video','spotify','spotdl','soundcloud','sc','saavn','jiosaavn','shazam','lyrics','ytmusic'],
  MODERACAO: ['antidemote','antikick','antipromote','antideletegc','antichangeowner','antichangedesc','antichangename','antiall','antioff','antion','antistatus','antilist','antiset','antihelp','antimenu','antireset','antispamcall','antispammsg','antispamsticker','antispamimage','antispamvideo','antispamdoc','antifloodmsg','antifloodtag','antifloodlink','antifloodmedia','antirepeat','antidupe','antileave','antiadd','antiremove','antichangeinfo','antichangepic','antichangesubject','antichangesettings','antichangepermissions','antiprivacy','antijoin','antikickall','antidemoteall','antipromoteall','antidelete','antiedit','antiviewonce','antiviewonce2','antistatusmention','antisticker','antispam','antiflood','antibot','antibug','antivirus','antivirusfile','antiscam','antiphishing','antifake','antiraid','antigroup','antilink','antilinkgc','antiinvite','antitag','antitagall','antimention','antimentionall','antinsfw','antinsult','antiprofanity','antiporn','antigore','antiaudio','antivideo','antiimage','antidocument','anticontact','antilocation','antipoll','antichannel','antibroadcast']
}
const descr = {
  PESQUISA:'Pesquisa na plataforma indicada ou pesquisa geral.', LOGOS:'Cria uma identidade visual com IA; escreve o nome/tema depois do comando.', STICKER:'Cria, procura, descarrega ou converte figurinhas.', DOWNLOAD:'Descarrega conteúdo quando a origem e o formato forem suportados.', MUSICA:'Pesquisa ou descarrega áudio/vídeo quando suportado.', MODERACAO:'Ativa ou desativa uma proteção do grupo (on/off).'
}
export const menusCatalogo = Object.fromEntries(Object.entries(categorias).map(([cat, cmds])=>[cat,cmds.map(c=>[c,descr[cat]])]))
const aliasesImagem = new Set(categorias.LOGOS)
const searchCmds = new Set(categorias.PESQUISA)
const antiCmds = new Set(categorias.MODERACAO)
const mapDl = {download:'auto',dl:'auto',igdl:'auto',tiktokdl:'auto',fbdl:'auto',ytdl:'video',twitterdl:'auto',redditdl:'auto',pinterestdl:'auto',snapdl:'auto',threadsdl:'auto',mediafire:'auto',gdrive:'auto',drive:'auto',mega:'auto',terabox:'auto',zippyshare:'auto',apk:'auto',modapk:'auto',document:'auto',pdf:'auto',image:'auto',img:'auto',wallpaper:'auto',spotify:'audio',spotdl:'audio',soundcloud:'audio',sc:'audio',saavn:'audio',jiosaavn:'audio',song:'audio',music:'audio',mp3:'audio',mp4:'video',audio:'audio',video:'video',ytmusic:'audio'}
export const downloadsCatalogo = mapDl
const tiposArte = {
  logo: 'logótipo profissional', logo3d: 'logótipo 3D com volume e profundidade', logopro: 'logótipo premium profissional',
  logogaming: 'logótipo gaming agressivo', logoesports: 'emblema de equipa esports', logobrand: 'identidade visual de marca',
  logobusiness: 'logótipo empresarial elegante', logopersonal: 'logótipo pessoal exclusivo', logominimalist: 'logótipo minimalista',
  logoluxury: 'logótipo de luxo', logoneon: 'logótipo neon luminoso', logogold: 'logótipo dourado metálico',
  logosilver: 'logótipo prateado metálico', logodiamond: 'logótipo com acabamento de diamante', logofuturistic: 'logótipo futurista',
  logocorporate: 'logótipo corporativo', logovintage: 'logótipo vintage', logocreative: 'logótipo criativo',
  logomasculine: 'logótipo com estética masculina', logofeminine: 'logótipo com estética feminina', textlogo: 'arte tipográfica de logótipo',
  nameart: 'arte de nome personalizada', textart: 'arte tipográfica', artmaker: 'arte digital personalizada',
  covermaker: 'capa gráfica horizontal', bannermaker: 'banner gráfico horizontal', brandmaker: 'identidade visual de marca',
  '3dname': 'nome em tipografia 3D', stylename: 'nome com tipografia estilizada', cover: 'capa gráfica horizontal',
  cover3d: 'capa 3D horizontal', gamingcover: 'gaming cover horizontal', graffiticcover: 'graffiti cover horizontal',
  youtubecover: 'capa para YouTube', facebookcover: 'capa para Facebook', whatsappcover: 'capa para WhatsApp',
  discordbanner: 'banner para Discord', youtubebanner: 'banner para YouTube', profilebanner: 'banner de perfil',
  teamcover: 'capa de equipa', clancover: 'capa de clã gaming'
}
const tituloArte = cmd => ({ graffiticcover: 'Graffiti Cover', gamingcover: 'Gaming Cover', cover3d: '3D Cover',
  youtubecover: 'YouTube Cover', facebookcover: 'Facebook Cover', whatsappcover: 'WhatsApp Cover',
  discordbanner: 'Discord Banner', youtubebanner: 'YouTube Banner', profilebanner: 'Profile Banner',
  teamcover: 'Team Cover', clancover: 'Clan Cover' }[cmd] || 'Logo / Arte IA')
const promptLogo = (cmd, name) => {
  const tipo = tiposArte[cmd] || 'design gráfico original'
  const graffiti = cmd === 'graffiticcover'
  return `Cria ${tipo} de qualidade profissional, composição horizontal 16:9, pronta para usar como capa. Tema/nome principal: “${name}”. ` +
    (graffiti
      ? 'Estética graffiti urbana muito elaborada, letras wildstyle legíveis, contorno cromado branco, azul elétrico e preto, tinta spray, salpicos de tinta, energia visual, fundo com formas geométricas e profundidade 3D. '
      : 'Design visual marcante, tipografia personalizada e muito legível, composição equilibrada, iluminação e acabamento de alta qualidade adequados ao estilo pedido. ') +
    `O texto principal deve ser escrito EXATAMENTE assim, sem alterar, traduzir, acrescentar ou repetir letras: ${name}. Mantém o nome grande, central e claramente legível. Não acrescentes qualquer outro texto, assinatura, watermark, mockup, moldura ou logótipo de marca existente.`
}

async function enviarBotaoMenu(sock, jid) {
  const mensagem = generateWAMessageFromContent(jid, {
    interactiveMessage: {
      body: { text: estilizar('Queres voltar ao menu principal?') },
      nativeFlowMessage: { buttons: [{ name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '🪷 Menu', id: 'menu' }) }] }
    }
  }, { userJid: sock.user.id })
  await sock.relayMessage(jid, mensagem.message, { messageId: mensagem.key.id })
}

export async function executarCatalogo(ctx) {
 const {cmd,args,responder,erro,sock,jid,m,grupo:ehGrupo,admin,dono}=ctx
 const termo=args.join(' ').trim()
 if (aliasesImagem.has(cmd)) {
  if(!termo){await responder(caixa(cmd,`Exemplo: ${ctx.prefixoUsado||'/'}${cmd} HAIKYO`));return true}
  let avisoMsg
  try {
   await sock.sendPresenceUpdate('composing',jid).catch(()=>{})
   avisoMsg=await sock.sendMessage(jid,{text:`🪷  ${estilizar('A criar o teu design. Aguarda um momento...')}`}, {quoted:m})
   const out=await gerarImagem(promptLogo(cmd,termo))
   await sock.sendMessage(jid,{image:out.buffer,mimetype:out.mime,caption:caixaCrua(tituloArte(cmd),`${estilizar('Texto')}: ${termo}`,'Hɑɪƙყø 乂 ʙᴏᴛ')},{quoted:m})
   await enviarBotaoMenu(sock,jid)
  } catch(e){await erro(`Não foi possível criar a imagem: ${e.message}`)}
  finally {
   await sock.sendPresenceUpdate('paused',jid).catch(()=>{})
   if(avisoMsg?.key) await sock.sendMessage(jid,{delete:avisoMsg.key}).catch(()=>{})
  }
  return true
 }
 if(searchCmds.has(cmd)) {
  if(!termo){await responder(caixa(cmd,`Indica o que queres pesquisar. Ex.: ${ctx.prefixoUsado||'/'}${cmd} tema`));return true}
  if(['ytsearch','songsearch','musicsearch','videosearch','ytmusic'].includes(cmd)) {
   try { const {stdout}=await run('yt-dlp',['--flat-playlist','--dump-single-json','--no-warnings',`ytsearch5:${termo}`],{timeout:60000,maxBuffer:2*1024*1024}); const data=JSON.parse(stdout); const entries=(data.entries||[]).slice(0,5).map((x,i)=>`${i+1}. ${x.title||'Sem título'}\n${x.url||x.webpage_url||''}`).join('\n\n'); await responder(caixaCrua(`Resultados · ${cmd}`,entries||'Não encontrei resultados.')) }
   catch{await erro('Pesquisa indisponível: confirma se yt-dlp está instalado e atualizado.')} return true
  }
  return false
 }
 if(antiCmds.has(cmd)) {
  if(!ehGrupo){await erro('Este comando só funciona em grupos.');return true}
  if(!admin&&!dono){await responder(caixa('Aviso','Apenas administradores podem alterar proteções.'));return true}
  const config=grupo(jid); const v=(args[0]||'').toLowerCase()
  const protecoes=AUTOMACOES.filter(k=>k.startsWith('anti'))
  const ligadas=()=>Object.keys(config.on).filter(k=>k.startsWith('anti')&&config.on[k])
  if(cmd==='antilist'||cmd==='antihelp'||cmd==='antimenu'){const ativos=ligadas();await responder(caixa('Proteções ativas',ativos.length?ativos:'Nenhuma proteção ativa.'));return true}
  if(cmd==='antion'||cmd==='antiall'){for(const k of protecoes)config.on[k]=true;salvarGrupos();await responder(sucesso('Todas as proteções disponíveis foram ativadas.'));return true}
  if(cmd==='antioff'||cmd==='antireset'){for(const k of ligadas())delete config.on[k];salvarGrupos();await responder(sucesso('Proteções desativadas.'));return true}
  if(cmd==='antiset'){await responder(caixa('Anti-configuração',`Usa ${ctx.prefixoUsado||'/'}al on ou ${ctx.prefixoUsado||'/'}al off.`));return true}
  if(!['on','off'].includes(v)){await responder(caixa(cmd,`Usa ${ctx.prefixoUsado||'/'}${cmd} on ou ${ctx.prefixoUsado||'/'}${cmd} off.`));return true}
  config.on[PROTECAO_REAL[cmd]||cmd]=v==='on';salvarGrupos();await responder(sucesso(`${cmd}: ${v==='on'?'ativado':'desativado'}.`));return true
 }
 return false
}
