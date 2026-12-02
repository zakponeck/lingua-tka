// Reflejo de archivos adjuntos entre canales vinculados.
// Cuando un mensaje se refleja en el canal vinculado, sus archivos
// (imágenes, videos, etc.) se re-suben descargándolos de su URL de Discord
// y enviándolos de nuevo como adjuntos, para que se muestren como
// imagen/video dentro del mensaje (no solo como enlace de texto).
// Si un archivo es demasiado grande para re-subirlo, se publica su enlace
// como respaldo y se indica que no se pudo re-subir.

import { AttachmentBuilder } from 'discord.js';
import { truncateText, DISCORD_LIMIT } from './format.js';

// Decide si un adjunto se re-sube o se deja como enlace, solo por tamaño.
// `att` es { name, size, url }. Devuelve 'upload' o 'link'.
export function decideAttachment(att, maxBytes) {
  if (!att || typeof att.size !== 'number') return 'link';
  return att.size <= maxBytes ? 'upload' : 'link';
}

// Descarga los adjuntos de un mensaje para re-subirlos en otro canal.
// Devuelve { files, failed }: files son AttachmentBuilder listos para
// enviar; failed son { name, url } que se publican como enlace de respaldo.
// Máximo 10 archivos por mensaje (límite de Discord).
export async function downloadAttachments(attachments, maxBytes) {
  const files = [];
  const failed = [];
  for (const att of attachments.values()) {
    if (files.length >= 10) {
      failed.push({ name: att.name, url: att.url });
      continue;
    }
    if (decideAttachment(att, maxBytes) === 'link') {
      failed.push({ name: att.name, url: att.url });
      continue;
    }
    try {
      const res = await fetch(att.url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) {
        failed.push({ name: att.name, url: att.url });
        continue;
      }
      files.push(new AttachmentBuilder(buf, { name: att.name }));
    } catch (err) {
      console.error(`No se pudo descargar el adjunto ${att.name}:`, err.message);
      failed.push({ name: att.name, url: att.url });
    }
  }
  return { files, failed };
}

export function failedLinksText(failed) {
  if (!failed || !failed.length) return '';
  const lines = failed.map((f) => `- ${f.name}: ${f.url}`);
  return `\n\nNo se pudieron re-subir (demasiado grandes para Discord), aquí están los enlaces:\n${lines.join('\n')}`;
}

// Contenido del mensaje reflejado.
// - Con texto traducido: solo la traducción (la identidad del autor ya la
//   muestra el webhook, que publica con su nombre y avatar). SIN bandera
//   y SIN etiqueta de idioma: en un canal vinculado cada mensaje está en
//   el idioma de ese canal, así que no hay nada que etiquetar.
// - Solo archivos: una nota con quién lo publicó y en qué canal.
export function buildMirrorContent({ translated, authorName, sourceChannelId, failed }) {
  let content;
  if (translated) {
    content = translated;
  } else {
    content = `Archivos de ${authorName} en <#${sourceChannelId}>:`;
  }
  content += failedLinksText(failed);
  return truncateText(content, DISCORD_LIMIT);
}
