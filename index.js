// Lingua TKA — bot de Discord que traduce lo que escriben en TKA.
// Motor: Microsoft Translator (Azure AI Translator, plan gratuito F0:
// 2.000.000 caracteres/mes). Estilos:
//   - "repost" (MohCitrus): borra el original y lo re-publica por webhook
//     con el nombre y avatar del autor, con el original y las traducciones.
//   - "respuesta" (Lingua Link, rápido): responde al mensaje con las
//     traducciones, sin borrar nada.
// Canales vinculados: dos canales como versiones en dos idiomas del mismo
// canal; el bot traduce el texto y refleja los archivos adjuntos en ambos
// sentidos.
// Por persona: en un canal compartido todos ven lo mismo, así que el bot
// NO puede mostrar el mismo mensaje en distintos idiomas a distintas
// personas. La vía por persona es el MD: /dm-auto (opt-in) + /mi-idioma.
// Sin modo voz: la voz en vivo es de VoxBot (voz = VoxBot, texto = Lingua TKA).
// Los idiomas se eligen SIEMPRE por nombre o código explícito, nunca con
// banderas/emoji (una bandera no identifica un idioma). Las banderas
// SOLO se muestran junto al nombre del idioma, nunca eligen nada.
// Las traducciones se etiquetan con el nombre del autor y la bandera del
// idioma de esa traducción ("Anufa 🇬🇧: ..."), no con el nombre del idioma.
// Claves y tokens solo por variables de entorno, nunca en el código.

import 'dotenv/config';
import http from 'node:http';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} from 'discord.js';
import { store, QUOTA_MONTHLY, CAP_CHARS, WARN_AT, DEFAULT_LANGUAGES } from './src/store.js';
import {
  getLanguage,
  languageLabel,
  languageMark,
  resolveLanguage,
  suggestLanguages,
} from './src/languages.js';
import { translateText, billableChars } from './src/translator.js';
import { buildRepostContent, buildReplyContent, buildDmContent, truncateText, DISCORD_LIMIT } from './src/format.js';
import { downloadAttachments, failedLinksText, buildMirrorContent } from './src/mirror.js';
import { createDmQueue } from './src/dmqueue.js';

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const AZURE_KEY = process.env.AZURE_TRANSLATOR_KEY;
const AZURE_REGION = process.env.AZURE_TRANSLATOR_REGION || 'global';
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const GUILD_ID = (process.env.GUILD_ID || '').trim();
const DRY_RUN = process.env.DRY_RUN === '1';
// Tamaño máximo de un adjunto para re-subirlo al reflejar (por defecto 8 MB,
// el límite base de Discord sin boosts del servidor). Si un archivo es más
// grande, se publica su enlace como respaldo.
const MAX_MIRROR_BYTES = Number.parseInt(process.env.MAX_MIRROR_BYTES || String(8 * 1024 * 1024), 10);
const WEBHOOK_NAME = 'Lingua TKA';
// Confianza mínima de la detección de idioma de Azure para traducir.
const MIN_DETECT_SCORE = 0.5;

// ---- Servidor HTTP de salud (para UptimeRobot): GET / -> "ok" ----
const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok');
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('not found');
});
server.listen(PORT, () => console.log(`Lingua TKA: salud en puerto ${PORT} (GET / -> ok)`));

if (DRY_RUN) {
  console.log('DRY_RUN=1: servidor HTTP arrancado, sin iniciar sesión en Discord.');
}

if (!DRY_RUN && (!DISCORD_TOKEN || !AZURE_KEY)) {
  console.error('Faltan DISCORD_TOKEN o AZURE_TRANSLATOR_KEY en las variables de entorno.');
  process.exit(1);
}

// ---- Cliente de Discord ----
// MessageContent es un intent privilegiado: hay que activarlo en el
// Developer Portal (Bot > Privileged Gateway Intents > Message Content
// Intent) o el bot no podrá leer el texto de los mensajes.
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
});

// Evita reflejar/traducir dos veces el mismo mensaje (reintentos de Discord).
const processedMessages = new Set();
function markProcessed(id) {
  processedMessages.add(id);
  if (processedMessages.size > 5000) {
    const first = processedMessages.values().next().value;
    processedMessages.delete(first);
  }
}

// Cola de DM de traducción automática (/dm-auto): envíos de uno en uno
// con 1 s entre ellos, para no mandar decenas a la vez si un canal se
// pone muy activo. Máximo 50 pendientes; lo que sobre se descarta.
const dmQueue = createDmQueue(sendDmTranslation, { gapMs: 1000, maxQueued: 50 });

// ---- Utilidades de uso de Azure ----

function usagePaused() {
  return store.getUsage().chars >= CAP_CHARS;
}

function wouldExceedCap(projectedChars) {
  return store.getUsage().chars + projectedChars > CAP_CHARS;
}

async function checkWarn80() {
  const usage = store.getUsage();
  if (usage.warned80 || usage.chars < WARN_AT) return;
  const first = store.getChannels()[0];
  if (!first) return;
  try {
    const channel = await client.channels.fetch(first.id);
    if (channel && channel.isTextBased()) {
      await channel.send(
        `⚠️ Lingua TKA: ya se usaron ${usage.chars.toLocaleString('es-MX')} de ${QUOTA_MONTHLY.toLocaleString('es-MX')} caracteres de traducción este mes (80%). ` +
        `La traducción automática se pausará al llegar a ${CAP_CHARS.toLocaleString('es-MX')} caracteres y se reanudará el próximo mes.`,
      );
      store.markWarned80();
    }
  } catch (err) {
    console.error('No se pudo publicar el aviso del 80%:', err.message);
  }
}

// ---- Webhooks ("Post as the person") ----

async function getOrCreateWebhook(channel) {
  const webhooks = await channel.fetchWebhooks();
  const existing = webhooks.find((w) => w.name === WEBHOOK_NAME && w.owner?.id === client.user.id);
  if (existing) return existing;
  return channel.createWebhook({
    name: WEBHOOK_NAME,
    avatar: client.user.displayAvatarURL(),
    reason: 'Lingua TKA: re-publicar mensajes traducidos con el nombre del autor',
  });
}

// ---- Canales vinculados (reflejo en grupo, como Lingua Link) ----

async function handleMirror(message, link) {
  const others = link.others || [];
  if (!others.length) return;
  const text = (message.content || '').trim();
  const hasFiles = message.attachments.size > 0;
  if (!text && !hasFiles) return;

  // Guard de uso: el reflejo también gasta caracteres de Azure
  // (un texto × cada canal destino del grupo).
  const projected = text ? billableChars(text, others.length) : 0;
  if (projected > 0 && wouldExceedCap(projected)) {
    console.log(`Reflejo pausado por límite mensual (canal ${message.channelId}).`);
    return;
  }

  // UNA sola llamada a Azure con todos los idiomas destino del grupo.
  let translations = [];
  let detectedCode = null;
  if (text) {
    try {
      const result = await translateText(text, others.map((o) => o.lang), { key: AZURE_KEY, region: AZURE_REGION });
      detectedCode = result.detected?.language || null;
      translations = others.map((o, i) => result.translations[i]?.text || text);
      const added = store.addChars(billableChars(text, others.length));
      if (added.crossed80) await checkWarn80();
    } catch (err) {
      console.error('Error al traducir para el reflejo:', err.message);
      return;
    }
  }

  const authorName = message.member?.displayName || message.author.username;
  const avatarURL = message.author.displayAvatarURL();
  const { files, failed } = hasFiles
    ? await downloadAttachments(message.attachments, MAX_MIRROR_BYTES)
    : { files: [], failed: [] };

  for (let i = 0; i < others.length; i++) {
    const target = others[i];
    let targetChannel;
    try {
      targetChannel = await client.channels.fetch(target.id);
    } catch {
      console.error(`Reflejo: no se encontró el canal vinculado ${target.id}.`);
      continue;
    }
    if (!targetChannel || !targetChannel.isTextBased() || targetChannel.isDMBased()) continue;

    const content = buildMirrorContent({
      translated: text ? translations[i] : null,
      authorName,
      sourceChannelId: message.channelId,
      failed,
    });

    try {
      const webhook = await getOrCreateWebhook(targetChannel);
      await webhook.send({
        content,
        username: authorName,
        avatarURL,
        // Adjuntos nuevos por canal (mismo contenido, otro envío).
        files: files.length ? files.map((f) => new AttachmentBuilder(f.attachment, { name: f.name })) : undefined,
      });
      console.log(`Reflejo: mensaje ${message.id} -> #${target.id} (${target.lang})${detectedCode ? ` desde ${detectedCode}` : ''}.`);
    } catch (err) {
      console.error('Error al publicar el reflejo:', err.message);
    }
  }
}

// ---- Traducción automática por canal ----
// RAPIDEZ (requisito del dueño: más rápido que Lingua Link):
// cada mensaje se traduce con UNA sola llamada a Azure Translator y se
// publica en cuanto llega la respuesta. No hay colas, no hay esperas
// artificiales (sin temporizadores ni pausas en este flujo), no hay reintentos
// con pausa larga: si Azure falla, se registra el error y se omite ese
// mensaje. En modo "respuesta" y en canales vinculados, la respuesta o el
// reflejo sale inmediatamente. La única latencia es la de Azure
// (normalmente menos de 1 segundo) más la de Discord.
// La instancia gratuita de Render se duerme por inactividad; el monitor de
// UptimeRobot sobre GET /health la mantiene despierta para que la primera
// traducción no tarde ~50 s en despertar.

async function handleAutoTranslate(message, channelCfg) {
  const text = (message.content || '').trim();
  if (!text) return null; // Solo archivos: no hay texto que traducir.
  // No traducir enlaces sueltos (no hay nada que traducir).
  if (/^https?:\/\/\S+$/.test(text)) return null;

  const targets = store.getLanguages();
  if (!targets.length) return null;

  // Guard de uso antes de gastar caracteres.
  if (wouldExceedCap(billableChars(text, targets.length))) {
    console.log(`Auto-traducción pausada por límite mensual (canal ${message.channelId}).`);
    return null;
  }

  let result;
  try {
    result = await translateText(text, targets, { key: AZURE_KEY, region: AZURE_REGION });
  } catch (err) {
    console.error('Error al traducir:', err.message);
    return null;
  }

  const detected = result.detected;
  if (!detected || !detected.language || detected.score < MIN_DETECT_SCORE) {
    console.log(`Detección de idioma poco fiable (score ${detected?.score}), se omite el mensaje ${message.id}.`);
    return null;
  }
  const detectedCode = getLanguage(detected.language)?.code || detected.language;

  const translations = result.translations.filter(
    (t) => t.to.toLowerCase() !== detectedCode.toLowerCase(),
  );
  if (!translations.length) return null; // Ya está en el único idioma destino.

  // Contar caracteres reales (texto x idiomas a los que se tradujo).
  const added = store.addChars(billableChars(text, translations.length));
  if (added.crossed80) await checkWarn80();

  const authorName = message.member?.displayName || message.author.username;
  const avatarURL = message.author.displayAvatarURL();

  if (channelCfg.mode === 'respuesta') {
    // Modo rápido: responde al mensaje, sin borrar nada.
    const preferred = store.getUserLanguage(message.author.id);
    const content = buildReplyContent(translations, preferred, authorName);
    try {
      await message.reply({ content });
    } catch (err) {
      console.error('No se pudo responder con la traducción:', err.message);
    }
    return { detectedCode, translations };
  }

  // Modo "repost": borrar el original y re-publicarlo por webhook.
  // Si el mensaje tiene stickers (no se pueden re-subir), no se toca.
  if (message.stickers.size > 0) {
    console.log(`Mensaje ${message.id} tiene stickers: no se re-publica para no perderlos.`);
    return { detectedCode, translations };
  }
  const content = buildRepostContent(text, detectedCode, translations, authorName);
  try {
    const webhook = await getOrCreateWebhook(message.channel);
    const { files, failed } = message.attachments.size > 0
      ? await downloadAttachments(message.attachments, MAX_MIRROR_BYTES)
      : { files: [], failed: [] };
    const finalContent = truncateText(content + failedLinksText(failed), DISCORD_LIMIT);
    await message.delete();
    await webhook.send({
      content: finalContent,
      username: authorName,
      avatarURL,
      files: files.length ? files : undefined,
    });
  } catch (err) {
    console.error('Error en el modo repost:', err.message);
  }
  return { detectedCode, translations };
}

// ---- Traducción automática por DM (/dm-auto) ----
// Limitación de Discord: en un canal compartido todos ven lo mismo, así
// que el bot NO puede mostrar el mismo mensaje en distintos idiomas a
// distintas personas. La vía por persona es el MD: cada usuario activa
// /dm-auto (opt-in, por defecto apagado) y elige su idioma con
// /mi-idioma. Solo en canales de auto-traducción, solo si el mensaje no
// está ya en su idioma, nunca sus propios mensajes, nunca solo-archivos.
// Los DM también cuentan para el guard mensual y se pausan con él.

async function sendDmTranslation(job) {
  try {
    const user = await client.users.fetch(job.userId);
    await user.send({ content: buildDmContent(job) });
    return 'ok';
  } catch (err) {
    // 50007 = no se pueden enviar MD a ese usuario (los tiene cerrados).
    console.error(`DM a ${job.userId} falló (${err.code || err.message}): se desactiva su /dm-auto.`);
    store.markDmFailed(job.userId);
    return 'failed';
  }
}

async function handleDmTranslations(message, autoResult) {
  if (!autoResult) return;
  if (usagePaused()) return; // El guard mensual también pausa los DM.
  const text = (message.content || '').trim();
  if (!text) return;
  const recipients = store.getDmAutoUsers();
  if (!recipients.length) return;

  const { detectedCode, translations } = autoResult;
  const authorName = message.member?.displayName || message.author.username;
  const byLang = new Map(translations.map((t) => [t.to.toLowerCase(), t.text]));

  // Destinatarios válidos: con idioma preferido, distintos del autor y
  // con un idioma distinto al detectado.
  const wanted = [];
  for (const userId of recipients) {
    if (userId === message.author.id) continue;
    const lang = store.getUserLanguage(userId);
    if (!lang) continue;
    if (lang.toLowerCase() === detectedCode.toLowerCase()) continue;
    wanted.push({ userId, lang });
  }
  if (!wanted.length) return;

  const jobs = [];
  const extraLangs = [];
  for (const { userId, lang } of wanted) {
    const hit = byLang.get(lang.toLowerCase());
    if (hit) {
      jobs.push({ userId, authorName, channelId: message.channelId, translated: hit, lang });
    } else if (!extraLangs.includes(lang)) {
      extraLangs.push(lang);
    }
  }

  // Idiomas de DM que no están entre los destinos: una sola llamada extra
  // para todos ellos (no una por usuario).
  if (extraLangs.length > 0) {
    if (wouldExceedCap(billableChars(text, extraLangs.length))) {
      console.log('DM: la llamada extra pasaría el límite mensual, se omiten esos idiomas.');
    } else {
      try {
        const extra = await translateText(text, extraLangs, { key: AZURE_KEY, region: AZURE_REGION });
        const added = store.addChars(billableChars(text, extra.translations.length));
        if (added.crossed80) await checkWarn80();
        const extraByLang = new Map(extra.translations.map((t) => [t.to.toLowerCase(), t.text]));
        for (const { userId, lang } of wanted) {
          if (byLang.has(lang.toLowerCase())) continue; // ya tiene trabajo
          const hit = extraByLang.get(lang.toLowerCase());
          if (hit) jobs.push({ userId, authorName, channelId: message.channelId, translated: hit, lang });
        }
      } catch (err) {
        console.error('Error en la traducción extra para DM:', err.message);
      }
    }
  }

  for (const job of jobs) {
    if (!dmQueue.enqueue(job)) {
      console.log(`DM: cola llena, se descarta la traducción para ${job.userId}.`);
    }
  }
}

client.on(Events.MessageCreate, async (message) => {
  try {
    // Ignorar bots (incluido este bot), webhooks y mensajes ya procesados.
    if (message.author.bot || message.webhookId) return;
    if (processedMessages.has(message.id)) return;
    if (!message.guildId) return; // Solo en servidores, no en MD.
    // Ignorar comandos escritos como texto.
    if ((message.content || '').trim().startsWith('/')) return;

    const channelCfg = store.getChannel(message.channelId);
    const link = store.getLinkFor(message.channelId);
    if (!channelCfg && !link) return;

    markProcessed(message.id);

    // El vínculo es independiente del modo: primero se refleja, luego se
    // aplica la auto-traducción del canal (si la tiene) y después los DM
    // por persona (opt-in, solo en canales de auto-traducción).
    if (link) await handleMirror(message, link);
    let autoResult = null;
    if (channelCfg) autoResult = await handleAutoTranslate(message, channelCfg);
    if (channelCfg && autoResult) await handleDmTranslations(message, autoResult);
  } catch (err) {
    console.error('Error en MessageCreate:', err.message);
  }
});

// ---- Slash commands ----

function isAdmin(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
}

async function requireAdmin(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Este comando solo funciona dentro del servidor.', ephemeral: true });
    return false;
  }
  if (!isAdmin(interaction)) {
    await interaction.reply({ content: 'Solo los administradores pueden usar este comando.', ephemeral: true });
    return false;
  }
  return true;
}

const commands = [
  new SlashCommandBuilder()
    .setName('canal')
    .setDescription('Configurar los canales de traducción automática (solo administradores).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s
      .setName('agregar')
      .setDescription('Agregar un canal a la traducción automática.')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de texto.').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand((s) => s
      .setName('quitar')
      .setDescription('Quitar un canal de la traducción automática.')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de texto.').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand((s) => s
      .setName('listar')
      .setDescription('Ver los canales configurados, sus modos y sus vínculos.'))
    .addSubcommand((s) => s
      .setName('modo')
      .setDescription('Cambiar el modo de un canal: repost (MohCitrus) o respuesta (Lingua Link).')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de texto.').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption((o) => o.setName('modo').setDescription('Modo de traducción.')
        .addChoices(
          { name: 'repost — borra y re-publica como el autor (MohCitrus)', value: 'repost' },
          { name: 'respuesta — responde rápido sin borrar (Lingua Link)', value: 'respuesta' },
        ).setRequired(true)))
    .addSubcommand((s) => s
      .setName('vincular')
      .setDescription('Enlazar canales como versiones en distintos idiomas del mismo canal (grupo, como Lingua Link).')
      .addChannelOption((o) => o.setName('canal-a').setDescription('Primer canal.').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption((o) => o.setName('idioma-a').setDescription('Idioma del primer canal (nombre o código, p. ej. español o es).').setRequired(true).setAutocomplete(true))
      .addChannelOption((o) => o.setName('canal-b').setDescription('Segundo canal.').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption((o) => o.setName('idioma-b').setDescription('Idioma del segundo canal (nombre o código, p. ej. English o en).').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s
      .setName('desvincular')
      .setDescription('Quitar el vínculo de un canal.')
      .addChannelOption((o) => o.setName('canal').setDescription('Canal de texto.').addChannelTypes(ChannelType.GuildText).setRequired(true))),
  new SlashCommandBuilder()
    .setName('idiomas')
    .setDescription('Configurar los idiomas destino de la traducción (solo administradores).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((s) => s
      .setName('agregar')
      .setDescription('Agregar un idioma destino (nombre o código, p. ej. japonés o ja).')
      .addStringOption((o) => o.setName('idioma').setDescription('Nombre o código ISO del idioma.').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s
      .setName('quitar')
      .setDescription('Quitar un idioma destino.')
      .addStringOption((o) => o.setName('idioma').setDescription('Nombre o código ISO del idioma.').setRequired(true).setAutocomplete(true)))
    .addSubcommand((s) => s
      .setName('listar')
      .setDescription('Ver los idiomas destino y el límite configurado.'))
    .addSubcommand((s) => s
      .setName('menu')
      .setDescription('Elegir los idiomas del repost en un menú desplegable (como MohCitrus).'))
    .addSubcommand((s) => s
      .setName('limite')
      .setDescription('Fijar el máximo de idiomas destino permitidos.')
      .addIntegerOption((o) => o.setName('numero').setDescription('Máximo de idiomas destino (mínimo 1).').setMinValue(1).setMaxValue(50).setRequired(true))),
  new SlashCommandBuilder()
    .setName('traducir')
    .setDescription('Traducir un texto al idioma que elijas.')
    .addStringOption((o) => o.setName('texto').setDescription('Texto a traducir.').setRequired(true).setMaxLength(4000))
    .addStringOption((o) => o.setName('idioma').setDescription('Idioma destino (nombre o código). Si no eliges, usa tu /mi-idioma.').setAutocomplete(true)),
  new SlashCommandBuilder()
    .setName('mi-idioma')
    .setDescription('Guardar tu idioma preferido (destino por defecto de /traducir).')
    .addStringOption((o) => o.setName('idioma').setDescription('Nombre o código ISO del idioma (o "quitar" para borrarlo).').setRequired(true).setAutocomplete(true)),
  new SlashCommandBuilder()
    .setName('dm-auto')
    .setDescription('Recibir por MD la traducción automática en tu idioma (opt-in).')
    .addStringOption((o) => o.setName('estado').setDescription('Activar o desactivar la traducción por MD.')
      .addChoices(
        { name: 'on — recibir traducciones por MD', value: 'on' },
        { name: 'off — dejar de recibirlas', value: 'off' },
      ).setRequired(true)),
  new SlashCommandBuilder()
    .setName('estado')
    .setDescription('Ver canales, idiomas, vínculos y uso de traducción de este mes.'),
];

function channelsListText() {
  const channels = store.getChannels();
  if (!channels.length) return 'Ningún canal configurado.';
  return channels
    .map((c) => `<#${c.id}> — modo **${c.mode === 'respuesta' ? 'respuesta (Lingua Link, rápido)' : 'repost (MohCitrus)'}**`)
    .join('\n');
}

function linksListText() {
  const links = store.getLinks();
  if (!links.length) return 'Ningún vínculo.';
  return links
    .map((l) => l.channels.map((c) => `<#${c.id}> (${languageLabel(c.lang)})`).join(' ↔ '))
    .join('\n');
}

function languagesListText() {
  const langs = store.getLanguages();
  const limit = store.getLanguageLimit();
  return `${langs.map((c) => languageLabel(c)).join(', ')}\nLímite: ${limit} idioma(s) (${langs.length} en uso).`;
}

async function handleCanal(interaction) {
  if (!(await requireAdmin(interaction))) return;
  const sub = interaction.options.getSubcommand();
  if (sub === 'agregar') {
    const channel = interaction.options.getChannel('canal');
    const res = store.addChannel(channel.id);
    await interaction.reply({
      content: res.ok
        ? `✅ Canal <#${channel.id}> agregado a la traducción automática (modo **repost**). Cámbialo con /canal modo si lo quieres en modo respuesta.`
        : `El canal <#${channel.id}> ya estaba en la lista.`,
      ephemeral: true,
    });
  } else if (sub === 'quitar') {
    const channel = interaction.options.getChannel('canal');
    const res = store.removeChannel(channel.id);
    await interaction.reply({
      content: res.ok
        ? `✅ Canal <#${channel.id}> quitado de la traducción automática (también se quitó su vínculo, si tenía).`
        : `El canal <#${channel.id}> no estaba en la lista.`,
      ephemeral: true,
    });
  } else if (sub === 'listar') {
    await interaction.reply({
      content: `**Canales de traducción automática:**\n${channelsListText()}\n\n**Vínculos (canal → idioma):**\n${linksListText()}`,
      ephemeral: true,
    });
  } else if (sub === 'modo') {
    const channel = interaction.options.getChannel('canal');
    const mode = interaction.options.getString('modo');
    const res = store.setChannelMode(channel.id, mode);
    await interaction.reply({
      content: res.ok
        ? `✅ Canal <#${channel.id}> ahora en modo **${mode}** (${mode === 'respuesta' ? 'responde rápido sin borrar (Lingua Link)' : 'borra y re-publica como el autor (MohCitrus)'}).`
        : `El canal <#${channel.id}> no está en la lista de traducción. Agrégalo primero con /canal agregar.`,
      ephemeral: true,
    });
  } else if (sub === 'vincular') {
    const channelA = interaction.options.getChannel('canal-a');
    const channelB = interaction.options.getChannel('canal-b');
    const langA = resolveLanguage(interaction.options.getString('idioma-a'));
    const langB = resolveLanguage(interaction.options.getString('idioma-b'));
    if (!langA) {
      await interaction.reply({ content: `❌ Idioma no válido: "${interaction.options.getString('idioma-a')}". Escribe el nombre o el código ISO (p. ej. "español" o "es").`, ephemeral: true });
      return;
    }
    if (!langB) {
      await interaction.reply({ content: `❌ Idioma no válido: "${interaction.options.getString('idioma-b')}". Escribe el nombre o el código ISO (p. ej. "English" o "en").`, ephemeral: true });
      return;
    }
    const res = store.addLink(channelA.id, langA.code, channelB.id, langB.code);
    if (!res.ok && res.error === 'same') {
      await interaction.reply({ content: '❌ No se puede vincular un canal consigo mismo.', ephemeral: true });
    } else if (!res.ok && res.error === 'already-linked') {
      await interaction.reply({ content: '❌ Esos dos canales ya están en el mismo grupo.', ephemeral: true });
    } else if (!res.ok && res.error === 'different-groups') {
      await interaction.reply({ content: '❌ Esos canales están en grupos distintos. Quita uno con /canal desvincular primero.', ephemeral: true });
    } else {
      const members = res.group.map((c) => `<#${c.id}> (${languageLabel(c.lang)})`).join(' ↔ ');
      await interaction.reply({
        content: `✅ Grupo vinculado:\n${members}\nLos mensajes se traducen y los archivos (imágenes, videos) se reflejan en todos los canales del grupo.`,
        ephemeral: true,
      });
    }
  } else if (sub === 'desvincular') {
    const channel = interaction.options.getChannel('canal');
    const res = store.removeLink(channel.id);
    await interaction.reply({
      content: res.ok
        ? `✅ Vínculo del canal <#${channel.id}> eliminado.`
        : `El canal <#${channel.id}> no tenía ningún vínculo.`,
      ephemeral: true,
    });
  }
}

const IDIOMAS_MENU_ID = 'lingua-idiomas-menu';

// Menú desplegable para elegir los idiomas del repost (estilo MohCitrus).
// Discord permite como máximo 25 opciones: se muestran los idiomas
// actuales primero y se completa con la lista por defecto.
function buildIdiomasMenuRow() {
  const current = store.getLanguages();
  const limit = store.getLanguageLimit();
  const codes = [...new Set([...current, ...DEFAULT_LANGUAGES])].slice(0, 25);
  const options = codes.map((code) => {
    const lang = getLanguage(code);
    return new StringSelectMenuOptionBuilder()
      .setLabel(languageLabel(code))
      .setDescription(lang?.es || code)
      .setValue(code)
      .setDefault(current.includes(code));
  });
  const menu = new StringSelectMenuBuilder()
    .setCustomId(IDIOMAS_MENU_ID)
    .setPlaceholder('Elige los idiomas del repost')
    .setMinValues(1)
    .setMaxValues(Math.min(limit, options.length))
    .addOptions(options);
  return new ActionRowBuilder().addComponents(menu);
}

function idiomasMenuText() {
  return '**Idiomas del repost:** marca los idiomas que quieres que aparezcan en la traducción automática. Solo se muestran los marcados.\n'
    + `Ahora: ${languagesListText()}\nPara un idioma fuera de esta lista usa /idiomas agregar.`;
}

async function handleIdiomas(interaction) {
  if (!(await requireAdmin(interaction))) return;
  const sub = interaction.options.getSubcommand();
  if (sub === 'agregar') {
    const input = interaction.options.getString('idioma');
    const lang = resolveLanguage(input);
    if (!lang) {
      await interaction.reply({ content: `❌ Idioma no válido: "${input}". Escribe el nombre o el código ISO (p. ej. "japonés" o "ja"). Nunca se usan banderas para elegir idioma.`, ephemeral: true });
      return;
    }
    const res = store.addLanguage(lang.code);
    if (!res.ok && res.error === 'exists') {
      await interaction.reply({ content: `${languageLabel(lang.code)} ya estaba en la lista.`, ephemeral: true });
    } else if (!res.ok && res.error === 'limit') {
      await interaction.reply({ content: `❌ Límite alcanzado: ya hay ${res.limit} idioma(s) destino. Quita uno con /idiomas quitar o sube el límite con /idiomas limite.`, ephemeral: true });
    } else {
      await interaction.reply({ content: `✅ ${languageLabel(lang.code)} agregado a los idiomas destino.\n${languagesListText()}`, ephemeral: true });
    }
  } else if (sub === 'quitar') {
    const input = interaction.options.getString('idioma');
    const lang = resolveLanguage(input);
    if (!lang) {
      await interaction.reply({ content: `❌ Idioma no válido: "${input}".`, ephemeral: true });
      return;
    }
    const res = store.removeLanguage(lang.code);
    if (!res.ok && res.error === 'not-found') {
      await interaction.reply({ content: `${languageLabel(lang.code)} no estaba en la lista.`, ephemeral: true });
    } else if (!res.ok && res.error === 'last') {
      await interaction.reply({ content: '❌ No se puede quitar el último idioma destino. Debe quedar al menos uno.', ephemeral: true });
    } else {
      await interaction.reply({ content: `✅ ${languageLabel(lang.code)} quitado de los idiomas destino.\n${languagesListText()}`, ephemeral: true });
    }
  } else if (sub === 'listar') {
    await interaction.reply({ content: `**Idiomas destino:**\n${languagesListText()}`, ephemeral: true });
  } else if (sub === 'menu') {
    if (store.getLanguages().length > 25) {
      await interaction.reply({ content: '❌ La lista tiene más de 25 idiomas y el menú solo muestra 25. Quita algunos con /idiomas quitar y vuelve a abrir el menú.', ephemeral: true });
      return;
    }
    await interaction.reply({ content: idiomasMenuText(), components: [buildIdiomasMenuRow()], ephemeral: true });
  } else if (sub === 'limite') {
    const n = interaction.options.getInteger('numero');
    const res = store.setLanguageLimit(n);
    if (!res.ok) {
      await interaction.reply({ content: '❌ El límite debe ser al menos 1.', ephemeral: true });
      return;
    }
    const warn = res.warning
      ? `\n⚠️ La lista ya tiene ${res.count} idioma(s), más que el nuevo límite (${res.limit}). No se podrán agregar más hasta quitar alguno.`
      : '';
    await interaction.reply({ content: `✅ Límite de idiomas destino: **${res.limit}**.${warn}`, ephemeral: true });
  }
}

async function handleIdiomasMenu(interaction) {
  if (!(await requireAdmin(interaction))) return;
  const res = store.setLanguages(interaction.values);
  if (!res.ok && res.error === 'empty') {
    await interaction.update({ content: '❌ Elige al menos un idioma.', components: [buildIdiomasMenuRow()] });
    return;
  }
  if (!res.ok && res.error === 'limit') {
    await interaction.update({ content: `❌ Solo caben ${res.limit} idioma(s). Quita alguno o sube el límite con /idiomas limite.`, components: [buildIdiomasMenuRow()] });
    return;
  }
  await interaction.update({
    content: `✅ Idiomas del repost actualizados.\n${languagesListText()}\n\nMarca otros si quieres cambiarlos:`,
    components: [buildIdiomasMenuRow()],
  });
}

async function handleTraducir(interaction) {
  await interaction.deferReply();
  const text = interaction.options.getString('texto');
  const input = interaction.options.getString('idioma');
  let target = null;
  if (input) {
    target = resolveLanguage(input);
    if (!target) {
      await interaction.editReply(`❌ Idioma no válido: "${input}". Escribe el nombre o el código ISO (p. ej. "japonés" o "ja").`);
      return;
    }
  } else {
    const pref = store.getUserLanguage(interaction.user.id);
    if (pref) target = getLanguage(pref);
    if (!target) {
      await interaction.editReply('Elige un idioma destino o guarda tu preferido con /mi-idioma (p. ej. /mi-idioma español).');
      return;
    }
  }
  if (usagePaused()) {
    await interaction.editReply('⏸️ Se alcanzó el límite mensual de traducción (1.900.000 caracteres). La traducción se reanuda el próximo mes.');
    return;
  }
  if (wouldExceedCap(billableChars(text, 1))) {
    await interaction.editReply('⏸️ Este texto pasaría el límite mensual de traducción (1.900.000 caracteres). Inténtalo el próximo mes.');
    return;
  }
  try {
    const result = await translateText(text, [target.code], { key: AZURE_KEY, region: AZURE_REGION });
    const translated = result.translations[0]?.text;
    if (!translated) {
      await interaction.editReply('No se pudo traducir ese texto. Inténtalo de nuevo.');
      return;
    }
    store.addChars(billableChars(text, 1));
    const detected = result.detected?.language;
    const same = detected && detected.toLowerCase() === target.code.toLowerCase();
    const note = same ? '\n_(Ya estaba en ese idioma.)_' : (detected ? `\n_Detectado: ${languageLabel(detected)}._` : '');
    const authorName = interaction.member?.displayName || interaction.user.username;
    await interaction.editReply(`**${authorName} ${languageMark(target.code)}:** ${truncateText(translated, DISCORD_LIMIT - 100)}${note}`);
  } catch (err) {
    console.error('Error en /traducir:', err.message);
    await interaction.editReply('Error al traducir. Inténtalo de nuevo en un momento.');
  }
}

async function handleMiIdioma(interaction) {
  const input = interaction.options.getString('idioma');
  const norm = input.trim().toLowerCase();
  const userId = interaction.user.id;
  const dmStatus = () => (store.getDmAuto(userId)
    ? '\nTraducción automática por MD: **activada** (cámbiala con /dm-auto off).'
    : '\nTraducción automática por MD: desactivada (actívala con /dm-auto on).');
  if (norm === 'quitar' || norm === 'ninguno' || norm === 'none') {
    const hadDm = store.getDmAuto(userId);
    store.setUserLanguage(userId, null);
    if (hadDm) store.setDmAuto(userId, false);
    store.takeDmFailed(userId); // el aviso ya no aplica sin idioma
    await interaction.reply({
      content: '✅ Tu idioma preferido se borró. /traducir te pedirá elegir idioma cada vez.' +
        (hadDm ? '\nTambién se desactivó tu traducción automática por MD (ya no tienes idioma preferido).' : ''),
      ephemeral: true,
    });
    return;
  }
  const lang = resolveLanguage(input);
  if (!lang) {
    await interaction.reply({ content: `❌ Idioma no válido: "${input}". Escribe el nombre o el código ISO (p. ej. "polaco" o "pl").`, ephemeral: true });
    return;
  }
  store.setUserLanguage(userId, lang.code);
  let extra = dmStatus();
  if (store.takeDmFailed(userId)) {
    extra += '\n⚠️ Nota: tu traducción automática por MD se había desactivado sola porque no pude enviarte mensajes directos (¿los tienes cerrados?). Actívala de nuevo con /dm-auto on cuando los abras.';
  }
  await interaction.reply({ content: `✅ Tu idioma preferido es **${languageLabel(lang.code)}**. /traducir lo usará por defecto, y en modo respuesta tus traducciones a ese idioma aparecerán primero.${extra}`, ephemeral: true });
}

async function handleDmAuto(interaction) {
  const state = interaction.options.getString('estado');
  const userId = interaction.user.id;
  if (state === 'off') {
    const wasOn = store.getDmAuto(userId);
    store.setDmAuto(userId, false);
    await interaction.reply({
      content: wasOn
        ? '✅ Traducción automática por MD **desactivada**. Ya no recibirás traducciones por MD.'
        : 'La traducción automática por MD ya estaba desactivada.',
      ephemeral: true,
    });
    return;
  }
  // on: solo funciona si ya tiene /mi-idioma guardado.
  const lang = store.getUserLanguage(userId);
  if (!lang) {
    await interaction.reply({
      content: 'Primero guarda tu idioma con /mi-idioma (p. ej. /mi-idioma polaco) y luego activa /dm-auto on.',
      ephemeral: true,
    });
    return;
  }
  store.setDmAuto(userId, true);
  await interaction.reply({
    content: `✅ Traducción automática por MD **activada** en **${languageLabel(lang)}**.\n` +
      'Recibirás por MD la traducción de cada mensaje de los canales de traducción automática que no esté ya en tu idioma (nunca tus propios mensajes). Si cierras tus MD, se desactiva sola.',
    ephemeral: true,
  });
}

async function handleEstado(interaction) {
  const usage = store.getUsage();
  const pct = ((usage.chars / QUOTA_MONTHLY) * 100).toFixed(1);
  const paused = usage.chars >= CAP_CHARS;
  // Tu traducción por MD (solo la ves tú; /estado nunca muestra los
  // ajustes de DM de otros usuarios).
  const myLang = store.getUserLanguage(interaction.user.id);
  const myDm = store.getDmAuto(interaction.user.id);
  const dmText = myLang
    ? (myDm
      ? `Activada — recibes traducciones por MD en ${languageLabel(myLang)}`
      : `Desactivada — tu idioma es ${languageLabel(myLang)} (actívala con /dm-auto on)`)
    : 'Sin idioma preferido — guarda uno con /mi-idioma y activa /dm-auto on si quieres traducciones por MD.';
  const embed = new EmbedBuilder()
    .setTitle('Lingua TKA — estado')
    .setColor(paused ? 0xed4245 : 0x57f287)
    .addFields(
      { name: 'Canales de traducción automática', value: channelsListText() },
      { name: 'Idiomas destino (bandera + nombre + código)', value: languagesListText() },
      { name: 'Vínculos (canal → idioma)', value: linksListText() },
      { name: 'Tu traducción por MD (solo la ves tú)', value: dmText },
      {
        name: 'Uso de este mes',
        value: `${usage.chars.toLocaleString('es-MX')} / ${QUOTA_MONTHLY.toLocaleString('es-MX')} caracteres (${pct}%)\n` +
          `Estado: **${paused ? 'PAUSADA (límite mensual alcanzado)' : 'ACTIVA'}** — se pausa a los ${CAP_CHARS.toLocaleString('es-MX')} caracteres.`,
      },
    )
    .setFooter({ text: 'Microsoft Translator (Azure F0) · 2.000.000 caracteres/mes gratis' });
  await interaction.reply({ embeds: [embed], ephemeral: true });
}

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    // Autocompletado de idiomas (por nombre o código, nunca por banderas).
    if (interaction.isAutocomplete()) {
      const focused = interaction.options.getFocused(true);
      if (focused.name === 'idioma') {
        const configured = store.getLanguages();
        let choices;
        if (interaction.commandName === 'idiomas' && interaction.options.getSubcommand() === 'quitar') {
          choices = suggestLanguages(focused.value).filter((c) => configured.includes(c.value));
        } else if (interaction.commandName === 'canal') {
          choices = suggestLanguages(focused.value);
        } else {
          choices = suggestLanguages(focused.value, configured);
        }
        await interaction.respond(choices);
      }
      return;
    }
    // Menú desplegable de idiomas (de /idiomas menu).
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === IDIOMAS_MENU_ID) await handleIdiomasMenu(interaction);
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName === 'canal') await handleCanal(interaction);
    else if (interaction.commandName === 'idiomas') await handleIdiomas(interaction);
    else if (interaction.commandName === 'traducir') await handleTraducir(interaction);
    else if (interaction.commandName === 'mi-idioma') await handleMiIdioma(interaction);
    else if (interaction.commandName === 'dm-auto') await handleDmAuto(interaction);
    else if (interaction.commandName === 'estado') await handleEstado(interaction);
  } catch (err) {
    console.error('Error en InteractionCreate:', err.message);
    try {
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: 'Ocurrió un error. Inténtalo de nuevo.', ephemeral: true });
      } else if (interaction.isRepliable() && interaction.deferred) {
        await interaction.editReply('Ocurrió un error. Inténtalo de nuevo.');
      }
    } catch { /* ya no se puede responder */ }
  }
});

// ---- Arranque ----

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  const body = commands.map((c) => c.toJSON());
  if (GUILD_ID) {
    await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body });
    console.log(`Comandos registrados en el servidor ${GUILD_ID}.`);
  } else {
    await rest.put(Routes.applicationCommands(client.user.id), { body });
    console.log('Comandos registrados globalmente (pueden tardar hasta 1 hora en aparecer).');
  }
}

client.once(Events.ClientReady, async () => {
  console.log(`Lingua TKA lista como ${client.user.tag}.`);
  try {
    await registerCommands();
  } catch (err) {
    console.error('No se pudieron registrar los comandos:', err.message);
  }
});

if (!DRY_RUN) {
  client.login(DISCORD_TOKEN).catch((err) => {
    console.error('No se pudo iniciar sesión en Discord:', err.message);
    process.exit(1);
  });
}

process.on('SIGTERM', () => {
  console.log('SIGTERM: cerrando Lingua TKA.');
  server.close();
  client.destroy();
  process.exit(0);
});
process.on('SIGINT', () => {
  console.log('SIGINT: cerrando Lingua TKA.');
  server.close();
  client.destroy();
  process.exit(0);
});
