// Formato de los mensajes que publica Lingua TKA.
// Límite de Discord: 2000 caracteres por mensaje.
// Los idiomas se etiquetan con bandera + endónimo + código ISO
// (p. ej. "🇵🇱 polski (pl)"). La bandera es SOLO para mostrar: nunca
// se usa para elegir idioma.
// Las traducciones se etiquetan con el NOMBRE DEL AUTOR y la marca del
// idioma de ESA traducción (la bandera si hay una asignada, si no el
// endónimo), p. ej. "**Anufa 🇬🇧:** Hello" — en vez del nombre del
// idioma ("English:"). Así se ve quién habló y en qué idioma está cada
// traducción, sin importar en qué canal se lea.

import { languageLabel, languageMark } from './languages.js';

export const DISCORD_LIMIT = 2000;

export function truncateText(text, max) {
  const s = String(text || '');
  if (s.length <= max) return s;
  if (max <= 1) return '…';
  return s.slice(0, max - 1) + '…';
}

// Recorta los contenidos más largos hasta que el conjunto de líneas quepa
// en el límite. `lines` es [{ label, text }]; el resultado es el texto
// final con cada línea como "**etiqueta:** contenido".
// Separa un texto en oraciones, una por línea, para que las frases
// largas no lleguen como un solo bloque pegado. Se corta después de
// ".", "!" "?" o "…" (y sus equivalentes no latinos: 。！？। ॥ ؟)
// cuando sigue una mayúscula, una letra sin mayúsculas/minúsculas
// (china, japonesa, coreana, árabe, hindi…), un dígito o un signo de
// apertura (¿ ¡ " «). No se corta dentro de decimales como "3.5".
// Los saltos de línea que ya trae el texto se respetan. El tailandés
// no marca el fin de oración con ningún signo, así que no se puede
// separar por puntuación.
function splitSentences(text) {
  const splitLine = (line) => {
    const parts = [];
    let start = 0;
    const re = /([.!?…。！？।॥؟]+["”'»)\]]?)\s*(?=[\p{Lu}\p{Lo}\p{N}¿¡"“«])/gu;
    let m;
    while ((m = re.exec(line)) !== null) {
      const punctEnd = m.index + m[1].length;
      const beforePunct = line[m.index - 1] || '';
      const afterSpace = line.slice(punctEnd).trimStart()[0] || '';
      if (m[1].startsWith('.') && /\d/.test(beforePunct) && /\d/.test(afterSpace)) {
        continue; // Decimal como 3.5: no es fin de oración.
      }
      parts.push(line.slice(start, punctEnd));
      start = punctEnd + (m[0].length - m[1].length);
      re.lastIndex = start;
    }
    parts.push(line.slice(start));
    return parts.filter((s) => s.length > 0).join('\n');
  };
  return String(text || '')
    .split('\n')
    .map(splitLine)
    .join('\n');
}

export function fitLines(lines, limit = DISCORD_LIMIT) {
  const items = lines.map((l) => ({ label: l.label, text: splitSentences(String(l.text || '')) }));
  // Una línea en blanco entre entradas para que el repost no se vea
  // como un muro de texto pegado.
  const render = () => items.map((i) => `${i.label} ${i.text}`).join('\n\n');
  let guard = 0;
  while (render().length > limit && guard < 200) {
    guard += 1;
    // Recorta el contenido más largo que aún se pueda recortar.
    let longest = null;
    for (const item of items) {
      if (item.text.length > 10 && (!longest || item.text.length > longest.text.length)) {
        longest = item;
      }
    }
    if (!longest) break;
    const overflow = render().length - limit;
    const cut = Math.min(longest.text.length - 10, Math.max(1, overflow));
    longest.text = truncateText(longest.text, longest.text.length - cut);
  }
  let out = render();
  if (out.length > limit) out = truncateText(out, limit);
  return out;
}

// Etiqueta de una traducción: "**NombreDelAutor <marca>:**" donde la
// marca es la bandera del idioma de esa traducción (o su endónimo si no
// tiene bandera asignada). Si no hay autor, se usa el nombre del idioma.
function translationLabel(authorName, code) {
  if (!authorName) return `**${languageLabel(code)}:**`;
  return `**${authorName} ${languageMark(code)}:**`;
}

/**
 * Contenido del modo "repost" (estilo MohCitrus): el texto original con su
 * idioma detectado, seguido de las traducciones. El original nunca se pierde.
 * Cada traducción lleva la etiqueta "Autor <bandera>:" (aunque el mensaje
 * ya se publique por webhook con el nombre del autor).
 */
export function buildRepostContent(original, detectedCode, translations, authorName = null) {
  const lines = [
    { label: `**Original (${languageLabel(detectedCode)}):**`, text: original },
    ...translations.map((t) => ({
      label: translationLabel(authorName, t.to),
      text: t.text,
    })),
  ];
  return fitLines(lines);
}

/**
 * Contenido del DM de traducción automática (/dm-auto): quién escribió,
 * en qué canal, y la traducción. La traducción lleva la etiqueta
 * "Autor <bandera>:" en el idioma de esa traducción (`lang`).
 */
export function buildDmContent({ authorName, channelId, translated, lang = null }) {
  const label = lang
    ? `**${authorName} ${languageMark(lang)}:**`
    : `**${authorName}:**`;
  return truncateText(`${label} ${translated}\n_en <#${channelId}>_`, DISCORD_LIMIT);
}

/**
 * Contenido del modo "respuesta" (estilo Lingua Link, rápido): solo las
 * traducciones, una por línea. El original queda visible arriba porque la
 * respuesta cita el mensaje original. Si `preferredCode` (idioma de
 * /mi-idioma del autor) está entre las traducciones, va primero.
 * Cada traducción lleva la etiqueta "Autor <bandera>:".
 */
export function buildReplyContent(translations, preferredCode = null, authorName = null) {
  const ordered = [...translations];
  if (preferredCode) {
    const idx = ordered.findIndex((t) => t.to.toLowerCase() === String(preferredCode).toLowerCase());
    if (idx > 0) {
      const [first] = ordered.splice(idx, 1);
      ordered.unshift(first);
    }
  }
  const lines = ordered.map((t) => ({
    label: translationLabel(authorName, t.to),
    text: t.text,
  }));
  return fitLines(lines);
}
