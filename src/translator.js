// Cliente de Microsoft Translator (Azure AI Translator, REST v3.0).
// Docs: https://learn.microsoft.com/azure/ai-services/translator/reference/v3-0-translate
// La detección de idioma es automática: no se envía "from" y la respuesta
// trae detectedLanguage { language, score }.
//
// RAPIDEZ: una sola llamada por mensaje, sin reintentos ni esperas. La
// traducción de un mensaje es una petición HTTP a Azure y su respuesta se
// publica de inmediato; no hay colas ni delays en este módulo.

const TRANSLATE_URL = 'https://api.cognitive.microsofttranslator.com/translate';

/**
 * Traduce `text` a los idiomas `targets` (códigos ISO).
 * Devuelve { detected: { language, score } | null, translations: [{ to, text }] }.
 * Lanza Error si Azure responde con un estado distinto de 200.
 */
export async function translateText(text, targets, { key, region }) {
  const params = new URLSearchParams({ 'api-version': '3.0' });
  for (const t of targets) params.append('to', t);
  const headers = {
    'Ocp-Apim-Subscription-Key': key,
    'Content-Type': 'application/json',
  };
  // El recurso Global no necesita región; uno regional sí.
  if (region && region.toLowerCase() !== 'global') {
    headers['Ocp-Apim-Subscription-Region'] = region;
  }
  const res = await fetch(`${TRANSLATE_URL}?${params}`, {
    method: 'POST',
    headers,
    body: JSON.stringify([{ Text: text }]),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Azure Translator ${res.status}: ${body.slice(0, 300)}`);
  }
  const json = await res.json();
  return parseTranslateResponse(json);
}

/**
 * Parsea la respuesta de Azure. Ejemplo de respuesta:
 * [{ detectedLanguage: { language: "es", score: 1.0 },
 *    translations: [{ text: "Hello", to: "en" }, { text: "Cześć", to: "pl" }] }]
 * Devuelve { detected, translations }. Si algo viene vacío, detected es null.
 */
export function parseTranslateResponse(json) {
  const first = Array.isArray(json) ? json[0] : null;
  if (!first || typeof first !== 'object') {
    return { detected: null, translations: [] };
  }
  const det = first.detectedLanguage;
  const detected = det && det.language
    ? { language: det.language, score: typeof det.score === 'number' ? det.score : 0 }
    : null;
  const translations = Array.isArray(first.translations)
    ? first.translations
        .filter((t) => t && t.to && typeof t.text === 'string')
        .map((t) => ({ to: t.to, text: t.text }))
    : [];
  return { detected, translations };
}

/**
 * Caracteres facturables de una llamada a Azure: Microsoft cobra el texto
 * de origen multiplicado por la cantidad de idiomas destino (cada idioma
 * destino cuenta el texto completo). Por eso el guard de uso del bot suma
 * texto.length * cantidadDeIdiomasDestino, que es el conteo conservador
 * (igual o mayor que el real) para no pasarse de la cuota gratuita.
 */
export function billableChars(text, targetCount) {
  return String(text || '').length * Math.max(0, targetCount);
}
