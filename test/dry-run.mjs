// Pruebas en seco de Lingua TKA (sin credenciales reales, sin Discord).
// Se ejecutan con: npm test   (node --test test/dry-run.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createStore, QUOTA_MONTHLY, CAP_CHARS, WARN_AT } from '../src/store.js';
import { resolveLanguage, getLanguage, languageLabel, languageFlag, languageMark, suggestLanguages } from '../src/languages.js';
import { parseTranslateResponse, billableChars } from '../src/translator.js';
import { buildRepostContent, buildReplyContent, buildDmContent, truncateText } from '../src/format.js';
import { decideAttachment, failedLinksText, buildMirrorContent } from '../src/mirror.js';
import { createDmQueue } from '../src/dmqueue.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lingua-tka-'));
}

// ---------- Configuración: canales y modos ----------

test('store: siembra canales desde TRANSLATE_CHANNELS y modo por defecto repost', () => {
  const dir = tmpDir();
  process.env.TRANSLATE_CHANNELS = '111,222';
  process.env.TRANSLATE_LANGUAGES = 'es,en,pl';
  process.env.LANGUAGE_LIMIT = '5';
  const s = createStore(dir);
  assert.deepEqual(s.getChannels(), [
    { id: '111', mode: 'repost' },
    { id: '222', mode: 'repost' },
  ]);
  delete process.env.TRANSLATE_CHANNELS;
  delete process.env.TRANSLATE_LANGUAGES;
  delete process.env.LANGUAGE_LIMIT;
});

test('store: agregar/quitar canal, cambiar modo, quitar también quita vínculos', () => {
  const s = createStore(tmpDir());
  assert.equal(s.addChannel('111').ok, true);
  assert.equal(s.addChannel('111').ok, false); // duplicado
  assert.equal(s.getChannel('111').mode, 'repost');
  assert.equal(s.setChannelMode('111', 'respuesta').ok, true);
  assert.equal(s.getChannel('111').mode, 'respuesta');
  assert.equal(s.setChannelMode('111', 'lento').ok, false);
  assert.equal(s.setChannelMode('999', 'repost').ok, false);
  s.addLink('111', 'es', '222', 'en');
  assert.equal(s.removeChannel('111').ok, true);
  assert.equal(s.getLinkFor('222'), null); // el vínculo se fue con el canal
  assert.equal(s.removeChannel('111').ok, false);
});

// ---------- Idiomas destino configurables ----------

test('store: idiomas por defecto son 25, límite 25 (agregar/quitar/límite)', () => {
  const s = createStore(tmpDir());
  assert.deepEqual(s.getLanguages(), ['es', 'en', 'pl', 'ja', 'fr', 'de', 'it', 'zh-Hans', 'ko', 'tr', 'ro', 'pt', 'ru', 'uk', 'ar', 'hi', 'id', 'vi', 'th', 'ms', 'nl', 'sv', 'da', 'fi', 'nb']);
  assert.equal(s.getLanguageLimit(), 25);
  // Con 25/25 no cabe otro idioma: el 26º se bloquea.
  const over = s.addLanguage('yue');
  assert.equal(over.ok, false);
  assert.equal(over.error, 'limit');
  assert.equal(over.limit, 25);
  assert.equal(s.addLanguage('es').ok, false); // duplicado
  assert.equal(s.addLanguage('xx').ok, false); // código inválido
  // Quitar uno deja hueco para agregar otro.
  assert.equal(s.removeLanguage('nb').ok, true);
  assert.equal(s.addLanguage('yue').ok, true);
  assert.equal(s.getLanguages().length, 25);
  assert.equal(s.removeLanguage('xx').ok, false);
  // Bajar el límite por debajo de la lista: avisa, no borra nada.
  const lowered = s.setLanguageLimit(2);
  assert.equal(lowered.ok, true);
  assert.equal(lowered.warning, true);
  assert.equal(s.getLanguages().length, 25); // sigue la lista completa
  assert.equal(s.addLanguage('cs').ok, false); // bloqueado por el límite hasta quitar alguno
  // Subir el límite a 26 permite agregar sin quitar nada.
  const s2 = createStore(tmpDir());
  assert.equal(s2.setLanguageLimit(26).ok, true);
  assert.equal(s2.addLanguage('yue').ok, true);
  assert.equal(s2.getLanguages().length, 26);
  // No se puede quitar el último idioma.
  const s3 = createStore(tmpDir());
  for (const code of ['en', 'pl', 'ja', 'fr', 'de', 'it', 'zh-Hans', 'ko', 'tr', 'ro', 'pt', 'ru', 'uk', 'ar', 'hi', 'id', 'vi', 'th', 'ms', 'nl', 'sv', 'da', 'fi', 'nb']) {
    assert.equal(s3.removeLanguage(code).ok, true);
  }
  assert.equal(s3.removeLanguage('es').ok, false);
  assert.equal(s3.setLanguageLimit(0).ok, false);
});

test('store: setLanguages reemplaza la lista de una vez (menú de /idiomas menu)', () => {
  const s = createStore(tmpDir());
  assert.equal(s.setLanguages(['es', 'en', 'pl']).ok, true);
  assert.deepEqual(s.getLanguages(), ['es', 'en', 'pl']);
  // Códigos inválidos se ignoran y no se duplican.
  assert.equal(s.setLanguages(['es', 'xx', 'en', 'es']).ok, true);
  assert.deepEqual(s.getLanguages(), ['es', 'en']);
  // Vacía no vale: debe quedar al menos un idioma.
  assert.equal(s.setLanguages([]).ok, false);
  assert.equal(s.setLanguages(['xx']).ok, false);
  assert.deepEqual(s.getLanguages(), ['es', 'en']);
  // Más que el límite no cabe.
  const over = s.setLanguages(['es', 'en', 'pl', 'ja', 'fr', 'de', 'it', 'zh-Hans', 'ko', 'tr', 'ro', 'pt', 'ru', 'uk', 'ar', 'hi', 'id', 'vi', 'th', 'ms', 'nl', 'sv', 'da', 'fi', 'nb', 'yue']);
  assert.equal(over.ok, false);
  assert.equal(over.error, 'limit');
  assert.deepEqual(s.getLanguages(), ['es', 'en']);
});

test('store: siembra grupos vinculados desde LINK_GROUPS', () => {
  const dir = tmpDir();
  process.env.LINK_GROUPS = '111:es,222:pl,333:ja;444:en,555:fr';
  const s = createStore(dir);
  assert.deepEqual(s.getLinks(), [
    { channels: [{ id: '111', lang: 'es' }, { id: '222', lang: 'pl' }, { id: '333', lang: 'ja' }] },
    { channels: [{ id: '444', lang: 'en' }, { id: '555', lang: 'fr' }] },
  ]);
  assert.deepEqual(s.getLinkFor('333'), { myLang: 'ja', others: [{ id: '111', lang: 'es' }, { id: '222', lang: 'pl' }] });
  delete process.env.LINK_GROUPS;
  // Entradas inválidas se ignoran y un grupo de menos de 2 se descarta.
  const dir2 = tmpDir();
  process.env.LINK_GROUPS = '111:es;222:xx,333:ja';
  const s2 = createStore(dir2);
  assert.deepEqual(s2.getLinks(), []);
  delete process.env.LINK_GROUPS;
});

// ---------- Canales vinculados ----------

test('store: vincular/desvincular, ambos sentidos, cualquier idioma de Azure', () => {
  const s = createStore(tmpDir());
  assert.equal(s.addLink('111', 'es', '222', 'ja').ok, true);
  // Visto desde cada lado.
  assert.deepEqual(s.getLinkFor('111'), { myLang: 'es', others: [{ id: '222', lang: 'ja' }] });
  assert.deepEqual(s.getLinkFor('222'), { myLang: 'ja', others: [{ id: '111', lang: 'es' }] });
  // No solo es/en/pl: japonés, francés, alemán, rumano también valen.
  const s2 = createStore(tmpDir());
  assert.equal(s2.addLink('1', 'fr', '2', 'de').ok, true);
  assert.equal(s2.addLink('3', 'ro', '4', 'ko').ok, true);
  // Errores.
  assert.equal(s.addLink('111', 'es', '111', 'en').error, 'same');
  assert.equal(s.addLink('111', 'es', '222', 'ja').error, 'already-linked'); // mismo grupo
  assert.equal(s.addLink('333', 'xx', '444', 'en').error, 'invalid-lang');
  assert.equal(s.removeLink('222').ok, true);
  assert.equal(s.getLinkFor('111'), null);
  assert.equal(s.removeLink('222').ok, false);
});

test('store: grupos de canales vinculados (como Lingua Link), migración de pares', () => {
  const s = createStore(tmpDir());
  // Un par es un grupo de 2; sumar un tercer canal lo agranda.
  assert.equal(s.addLink('111', 'es', '222', 'pl').ok, true);
  assert.equal(s.addLink('111', 'es', '333', 'ja').ok, true);
  assert.deepEqual(s.getLinkFor('111'), { myLang: 'es', others: [{ id: '222', lang: 'pl' }, { id: '333', lang: 'ja' }] });
  assert.deepEqual(s.getLinkFor('333'), { myLang: 'ja', others: [{ id: '111', lang: 'es' }, { id: '222', lang: 'pl' }] });
  // Otro grupo aparte: mezclar grupos no vale.
  assert.equal(s.addLink('444', 'en', '555', 'fr').ok, true);
  assert.equal(s.addLink('111', 'es', '444', 'en').error, 'different-groups');
  // Quitar un canal lo saca del grupo; si quedan menos de 2, se disuelve.
  assert.equal(s.removeLink('333').ok, true);
  assert.deepEqual(s.getLinkFor('111'), { myLang: 'es', others: [{ id: '222', lang: 'pl' }] });
  assert.equal(s.removeLink('222').ok, true);
  assert.equal(s.getLinkFor('111'), null);
  assert.deepEqual(s.getLinks(), [{ channels: [{ id: '444', lang: 'en' }, { id: '555', lang: 'fr' }] }]);
  // Migración: un par guardado en el formato viejo se lee como grupo.
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({
    channels: [], languages: ['es', 'en'], languageLimit: 25,
    links: [{ a: '111', langA: 'es', b: '222', langB: 'pl' }],
  }));
  const s2 = createStore(dir);
  assert.deepEqual(s2.getLinks(), [{ channels: [{ id: '111', lang: 'es' }, { id: '222', lang: 'pl' }] }]);
  assert.deepEqual(s2.getLinkFor('222'), { myLang: 'pl', others: [{ id: '111', lang: 'es' }] });
});

test('store: la configuración persiste en disco entre arranques', () => {
  const dir = tmpDir();
  const s1 = createStore(dir);
  s1.addChannel('111');
  s1.setChannelMode('111', 'respuesta');
  s1.addLanguage('ja');
  s1.addLink('111', 'es', '222', 'en');
  s1.setUserLanguage('user-1', 'pl');
  const s2 = createStore(dir);
  assert.equal(s2.getChannel('111').mode, 'respuesta');
  assert.ok(s2.getLanguages().includes('ja'));
  assert.deepEqual(s2.getLinkFor('111'), { myLang: 'es', others: [{ id: '222', lang: 'en' }] });
  assert.equal(s2.getUserLanguage('user-1'), 'pl');
});

// ---------- Idioma preferido por usuario ----------

test('store: /mi-idioma guardar, leer y borrar', () => {
  const s = createStore(tmpDir());
  assert.equal(s.getUserLanguage('u1'), null);
  assert.equal(s.setUserLanguage('u1', 'pl').ok, true);
  assert.equal(s.getUserLanguage('u1'), 'pl');
  assert.equal(s.setUserLanguage('u1', 'xx').ok, false);
  assert.equal(s.getUserLanguage('u1'), 'pl'); // el inválido no lo cambió
  assert.equal(s.setUserLanguage('u1', null).ok, true);
  assert.equal(s.getUserLanguage('u1'), null);
});

// ---------- Traducción automática por DM (/dm-auto) ----------

test('store: /dm-auto activar/desactivar, fallo de DM y aviso único', () => {
  const s = createStore(tmpDir());
  assert.equal(s.getDmAuto('u1'), false); // por defecto apagado (opt-in)
  assert.deepEqual(s.getDmAutoUsers(), []);
  assert.equal(s.setDmAuto('u1', true).ok, true);
  assert.equal(s.getDmAuto('u1'), true);
  assert.deepEqual(s.getDmAutoUsers(), ['u1']);
  assert.equal(s.setDmAuto('u2', true).ok, true);
  assert.equal(s.setDmAuto('u1', false).ok, true);
  assert.equal(s.getDmAuto('u1'), false);
  assert.deepEqual(s.getDmAutoUsers(), ['u2']);
  // Fallo de DM: se desactiva solo y deja aviso pendiente (una sola vez).
  assert.equal(s.markDmFailed('u2').ok, true);
  assert.equal(s.getDmAuto('u2'), false);
  assert.deepEqual(s.getDmAutoUsers(), []);
  assert.equal(s.takeDmFailed('u2'), true);
  assert.equal(s.takeDmFailed('u2'), false); // solo una vez
  // Reactivar borra un aviso pendiente.
  s.markDmFailed('u2');
  s.setDmAuto('u2', true);
  assert.equal(s.takeDmFailed('u2'), false);
  assert.equal(s.getDmAuto('u2'), true);
  // La configuración de DM persiste en disco entre arranques.
  const dir = tmpDir();
  const s1 = createStore(dir);
  s1.setUserLanguage('u9', 'pl');
  s1.setDmAuto('u9', true);
  const s2 = createStore(dir);
  assert.equal(s2.getUserLanguage('u9'), 'pl');
  assert.equal(s2.getDmAuto('u9'), true);
});

test('dmqueue: envíos en serie y en orden, con drain', async () => {
  const seen = [];
  const q = createDmQueue(async (job) => { seen.push(job); }, { gapMs: 0, maxQueued: 10 });
  assert.equal(q.enqueue('a'), true);
  assert.equal(q.enqueue('b'), true);
  assert.equal(q.enqueue('c'), true);
  await q.drain();
  assert.deepEqual(seen, ['a', 'b', 'c']);
  assert.equal(q.size(), 0);
  q.stop();
});

test('dmqueue: si se llena descarta lo nuevo', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const seen = [];
  const q = createDmQueue(async (job) => { seen.push(job); await gate; }, { gapMs: 0, maxQueued: 2 });
  assert.equal(q.enqueue('a'), true); // empieza a procesarse
  assert.equal(q.enqueue('b'), true); // en cola (1/2)
  assert.equal(q.enqueue('c'), true); // en cola (2/2)
  assert.equal(q.enqueue('d'), false); // llena: se descarta
  release();
  await q.drain();
  assert.deepEqual(seen, ['a', 'b', 'c']);
  q.stop();
});

test('dmqueue: un envío que falla no rompe la cola', async () => {
  const seen = [];
  const q = createDmQueue(async (job) => {
    if (job === 'bad') throw new Error('boom');
    seen.push(job);
  }, { gapMs: 0, maxQueued: 10 });
  q.enqueue('bad');
  q.enqueue('ok');
  await q.drain();
  assert.deepEqual(seen, ['ok']);
  q.stop();
});

// ---------- Uso mensual ----------

test('store: uso mensual, cambio de mes y aviso del 80%', () => {
  assert.equal(QUOTA_MONTHLY, 2_000_000);
  assert.equal(CAP_CHARS, 1_900_000);
  assert.equal(WARN_AT, 1_600_000);
  const dir = tmpDir();
  // Uso del mes anterior: al leer, se reinicia.
  fs.writeFileSync(
    path.join(dir, 'usage.json'),
    JSON.stringify({ month: '2020-01', chars: 12345, warned80: true }),
  );
  const s = createStore(dir);
  const fresh = s.getUsage();
  assert.equal(fresh.chars, 0);
  assert.equal(fresh.warned80, false);
  // Cruzar el 80% se detecta una sola vez.
  const first = s.addChars(1_600_000);
  assert.equal(first.total, 1_600_000);
  assert.equal(first.crossed80, true);
  const second = s.addChars(100);
  assert.equal(second.crossed80, false);
  s.markWarned80();
  assert.equal(s.getUsage().warned80, true);
});

// ---------- Resolución de idiomas (sin banderas) ----------

test('languages: códigos, nombres en español/inglés y alias', () => {
  assert.equal(resolveLanguage('ja')?.code, 'ja');
  assert.equal(resolveLanguage('JA')?.code, 'ja');
  assert.equal(resolveLanguage('japonés')?.code, 'ja');
  assert.equal(resolveLanguage('japones')?.code, 'ja');
  assert.equal(resolveLanguage('Japanese')?.code, 'ja');
  assert.equal(resolveLanguage('español')?.code, 'es');
  assert.equal(resolveLanguage('polaco')?.code, 'pl');
  assert.equal(resolveLanguage('English')?.code, 'en');
  assert.equal(resolveLanguage('zh-cn')?.code, 'zh-Hans');
  assert.equal(resolveLanguage('chino')?.code, 'zh-Hans');
  assert.equal(resolveLanguage('cantonés')?.code, 'yue');
  assert.equal(resolveLanguage('fr')?.code, 'fr');
  assert.equal(resolveLanguage('xx'), null);
  assert.equal(resolveLanguage(''), null);
  // Una bandera NO es un idioma: nunca debe resolver (error de Lingua Link).
  // Ni sola, ni junto a un nombre: la bandera no elige nada.
  assert.equal(resolveLanguage('🇯🇵'), null);
  assert.equal(resolveLanguage('🇵🇱'), null);
  assert.equal(resolveLanguage('🇬🇧'), null);
  assert.equal(resolveLanguage('🇬🇧 English'), null);
  assert.equal(resolveLanguage('🇵🇱 polski'), null);
  assert.equal(resolveLanguage('🇯🇵 日本語'), null);
  // La bandera es SOLO para mostrar: languageFlag da la bandera de los
  // 25 idiomas por defecto y '' para los demás (nunca se inventa una).
  assert.equal(languageFlag('ja'), '🇯🇵');
  assert.equal(languageFlag('en'), '🇬🇧');
  assert.equal(languageFlag('pl'), '🇵🇱');
  assert.equal(languageFlag('yue'), '');
  assert.equal(languageFlag('xx'), '');
  // languageMark: la bandera si hay una, si no el endónimo.
  assert.equal(languageMark('en'), '🇬🇧');
  assert.equal(languageMark('yue'), '粵語');
  assert.equal(languageMark('xx'), 'XX');
  // La etiqueta es bandera + endónimo + código ISO.
  assert.equal(languageLabel('ja'), '🇯🇵 日本語 (ja)');
  assert.equal(languageLabel('pl'), '🇵🇱 polski (pl)');
  assert.equal(languageLabel('en'), '🇬🇧 English (en)');
  // Sin bandera asignada: endónimo + código, sin inventar nada.
  assert.equal(languageLabel('yue'), '粵語 (yue)');
  assert.equal(languageLabel('xx'), 'XX');
  assert.equal(getLanguage('es')?.es, 'Español');
});

test('languages: los 25 por defecto se muestran con su bandera y su endónimo', () => {
  const expected = {
    es: ['🇪🇸', 'español'], en: ['🇬🇧', 'English'], pl: ['🇵🇱', 'polski'],
    ja: ['🇯🇵', '日本語'], fr: ['🇫🇷', 'français'], de: ['🇩🇪', 'Deutsch'],
    it: ['🇮🇹', 'italiano'], 'zh-Hans': ['🇨🇳', '中文'], ko: ['🇰🇷', '한국어'],
    tr: ['🇹🇷', 'Türkçe'], ro: ['🇷🇴', 'română'], pt: ['🇵🇹', 'português'],
    ru: ['🇷🇺', 'русский'], uk: ['🇺🇦', 'українська'], ar: ['🇸🇦', 'العربية'],
    hi: ['🇮🇳', 'हिन्दी'], id: ['🇮🇩', 'Bahasa Indonesia'], vi: ['🇻🇳', 'Tiếng Việt'],
    th: ['🇹🇭', 'ไทย'], ms: ['🇲🇾', 'Bahasa Melayu'], nl: ['🇳🇱', 'Nederlands'],
    sv: ['🇸🇪', 'svenska'], da: ['🇩🇰', 'dansk'], fi: ['🇫🇮', 'suomi'],
    nb: ['🇳🇴', 'norsk bokmål'],
  };
  assert.equal(Object.keys(expected).length, 25);
  for (const [code, [flag, name]] of Object.entries(expected)) {
    assert.equal(languageLabel(code), `${flag} ${name} (${code})`, code);
    assert.equal(languageFlag(code), flag, code);
    assert.equal(languageMark(code), flag, code);
  }
  // La entrada sigue aceptando español/inglés, pero lo que se MUESTRA es
  // bandera + endónimo: "japonés" resuelve a ja y se muestra como 🇯🇵 日本語.
  assert.equal(resolveLanguage('japonés')?.code, 'ja');
  assert.equal(resolveLanguage('japanese')?.code, 'ja');
  assert.equal(languageLabel(resolveLanguage('japonés').code), '🇯🇵 日本語 (ja)');
  assert.equal(languageLabel(resolveLanguage('polaco').code), '🇵🇱 polski (pl)');
  // El autocompletado también muestra bandera + endónimo.
  const found = suggestLanguages('jap').find((c) => c.value === 'ja');
  assert.equal(found?.name, '🇯🇵 日本語 (ja)');
});

test('languages: autocompletado (máx. 25, idiomas configurados primero)', () => {
  const all = suggestLanguages('ja');
  assert.ok(all.some((c) => c.value === 'ja'));
  assert.ok(all.length <= 25);
  const first = suggestLanguages('', ['pl', 'es']);
  assert.equal(first[0].value, 'pl');
});

// ---------- Cliente de Azure: parseo de respuesta ----------

test('translator: parsea la respuesta de Azure con detección y traducciones', () => {
  const sample = [
    {
      detectedLanguage: { language: 'es', score: 0.98 },
      translations: [
        { text: 'Hello', to: 'en' },
        { text: 'Cześć', to: 'pl' },
      ],
    },
  ];
  const parsed = parseTranslateResponse(sample);
  assert.deepEqual(parsed.detected, { language: 'es', score: 0.98 });
  assert.deepEqual(parsed.translations, [
    { to: 'en', text: 'Hello' },
    { to: 'pl', text: 'Cześć' },
  ]);
  // Sin detección o con respuesta vacía no rompe.
  assert.deepEqual(parseTranslateResponse([{ translations: [{ text: 'x', to: 'en' }] }]).detected, null);
  assert.deepEqual(parseTranslateResponse([]), { detected: null, translations: [] });
  assert.deepEqual(parseTranslateResponse(null), { detected: null, translations: [] });
  // Azure cobra el texto de origen por cada idioma destino.
  assert.equal(billableChars('abc', 3), 9);
  assert.equal(billableChars('abc', 0), 0);
});

// ---------- Formato de mensajes ----------

test('format: modo repost muestra el original y las traducciones como "Autor 🇫🇱:"', () => {
  const out = buildRepostContent('Hola a todos', 'es', [
    { to: 'en', text: 'Hello everyone' },
    { to: 'pl', text: 'Cześć wszystkim' },
  ], 'Anufa');
  assert.ok(out.includes('**Original (🇪🇸 español (es)):** Hola a todos'));
  // En un canal normal las traducciones se etiquetan con el nombre del
  // autor y la bandera del idioma de ESA traducción, no con el nombre
  // del idioma.
  assert.ok(out.includes('**Anufa 🇬🇧:** Hello everyone'));
  assert.ok(out.includes('**Anufa 🇵🇱:** Cześć wszystkim'));
  assert.ok(!out.includes('English (en):'));
  assert.ok(!out.includes('polski (pl):'));
  assert.ok(out.length <= 2000);
});

test('format: repost separa las oraciones de un texto largo, una por línea', () => {
  const out = buildRepostContent('Hola a todos. ¿Cómo están? Es genial.', 'es', [
    { to: 'en', text: 'Hello everyone. How are you? It is great.' },
  ], 'Anufa');
  // Cada oración en su propia línea, dentro de cada traducción.
  assert.ok(out.includes('**Anufa 🇬🇧:** Hello everyone.\nHow are you?\nIt is great.'));
  assert.ok(out.includes('**Original (🇪🇸 español (es)):** Hola a todos.\n¿Cómo están?\nEs genial.'));
  // Los decimales no se parten como si fueran fin de oración.
  const out2 = buildRepostContent('Tengo 3.5M de poder.', 'es', [
    { to: 'en', text: 'I have 3.5M power.' },
  ], 'Anufa');
  assert.ok(out2.includes('I have 3.5M power.'));
  assert.ok(!out2.includes('I have 3.\n5M power.'));
  // Escrituras no latinas: ruso (mayúscula cirílica), japonés (。sin
  // espacio) y chino (. sin espacio) también se separan por oración.
  const out3 = buildRepostContent('Hola. ¿Cómo están?', 'es', [
    { to: 'ru', text: 'Всем привет. Как дела?' },
    { to: 'ja', text: '皆さん、こんにちは。調子はどう?' },
    { to: 'zh-Hans', text: '大家好。你好吗？' },
  ], 'Anufa');
  assert.ok(out3.includes('**Anufa 🇷🇺:** Всем привет.\nКак дела?'));
  assert.ok(out3.includes('**Anufa 🇯🇵:** 皆さん、こんにちは。\n調子はどう?'));
  assert.ok(out3.includes('**Anufa 🇨🇳:** 大家好。\n你好吗？'));
});

test('format: repost sin bandera asignada usa el endónimo en la etiqueta', () => {
  const out = buildRepostContent('Hola', 'es', [
    { to: 'yue', text: '你好' },
  ], 'Anufa');
  // El cantonés no tiene bandera asignada: la etiqueta usa su endónimo.
  assert.ok(out.includes('**Anufa 粵語:** 你好'));
  // La línea de la traducción (no la del original, que es español y sí
  // lleva 🇪🇸) no tiene ninguna bandera.
  const translationLine = out.split('\n').find((l) => l.includes('你好'));
  assert.ok(translationLine && !/[\u{1F1E6}-\u{1F1FF}]/u.test(translationLine));
});

test('format: modo respuesta pone primero el idioma preferido del autor', () => {
  const out = buildReplyContent(
    [
      { to: 'en', text: 'Hello' },
      { to: 'pl', text: 'Cześć' },
    ],
    'pl',
    'Anufa',
  );
  assert.ok(out.indexOf('Anufa 🇵🇱:') < out.indexOf('Anufa 🇬🇧:'));
  assert.ok(!out.includes('Original'));
});

test('format: mensajes muy largos se recortan a 2000 caracteres', () => {
  const long = 'x'.repeat(5000);
  const out = buildRepostContent(long, 'es', [{ to: 'en', text: long }]);
  assert.ok(out.length <= 2000);
  assert.ok(out.includes('…'));
  assert.equal(truncateText('abc', 10), 'abc');
  assert.equal(truncateText('abcdef', 5), 'abcd…');
});

test('format: el DM es compacto (autor + bandera, traducción, canal) y se recorta a 2000', () => {
  const out = buildDmContent({ authorName: 'Ana', channelId: '111', translated: 'Hello everyone', lang: 'en' });
  assert.ok(out.includes('**Ana 🇬🇧:** Hello everyone'));
  assert.ok(out.includes('<#111>'));
  assert.ok(out.length <= 2000);
  const long = buildDmContent({ authorName: 'Ana', channelId: '111', translated: 'x'.repeat(5000), lang: 'en' });
  assert.ok(long.length <= 2000);
  assert.ok(long.includes('…'));
  // Sin bandera asignada, la etiqueta del DM usa el endónimo.
  const noFlag = buildDmContent({ authorName: 'Ana', channelId: '111', translated: '你好', lang: 'yue' });
  assert.ok(noFlag.includes('**Ana 粵語:** 你好'));
});

// ---------- Reflejo de archivos ----------

test('mirror: decide re-subir o dejar enlace según el tamaño', () => {
  const max = 8 * 1024 * 1024;
  assert.equal(decideAttachment({ name: 'foto.png', size: 1000 }, max), 'upload');
  assert.equal(decideAttachment({ name: 'foto.png', size: max }, max), 'upload');
  assert.equal(decideAttachment({ name: 'video.mp4', size: max + 1 }, max), 'link');
  assert.equal(decideAttachment({ name: 'video.mp4', size: 50 * 1024 * 1024 }, max), 'link');
});

test('mirror: contenido con traducción, solo archivos y enlaces de respaldo', () => {
  const withText = buildMirrorContent({
    translated: 'Hello',
    authorName: 'Ana',
    sourceChannelId: '111',
    failed: [],
  });
  assert.equal(withText, 'Hello');
  // REGLA (2026-12-02): en canales VINCULADOS el espejo NO lleva bandera
  // ni nombre de idioma — solo el texto traducido como el autor, porque
  // ese canal ya está en ese idioma. Tampoco lleva etiqueta "Autor:".
  assert.ok(!/[\u{1F1E6}-\u{1F1FF}]/u.test(withText));
  assert.ok(!withText.includes('Ana'));
  assert.ok(!withText.includes('English'));
  const filesOnly = buildMirrorContent({
    translated: null,
    authorName: 'Ana',
    sourceChannelId: '111',
    failed: [],
  });
  assert.ok(filesOnly.includes('Ana'));
  assert.ok(filesOnly.includes('<#111>'));
  const withFailed = buildMirrorContent({
    translated: 'Hello',
    authorName: 'Ana',
    sourceChannelId: '111',
    failed: [{ name: 'video.mp4', url: 'https://cdn.discordapp.com/x/video.mp4' }],
  });
  assert.ok(withFailed.includes('video.mp4'));
  assert.ok(withFailed.includes('https://cdn.discordapp.com/x/video.mp4'));
  assert.ok(withFailed.length <= 2000);
  assert.equal(failedLinksText([]), '');
});

// ---------- Rapidez: sin esperas artificiales en el flujo de traducción ----------
// Nota: src/dmqueue.js NO está en esta lista a propósito: su setTimeout es
// la pausa anti-spam de la cola de DM (/dm-auto), no parte del flujo de
// traducción dentro del canal (que sigue siendo inmediato).

test('speed: ningún setTimeout/setInterval en el flujo de traducción', () => {
  for (const file of ['index.js', 'src/translator.js', 'src/mirror.js', 'src/format.js', 'src/store.js']) {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.ok(!/setTimeout|setInterval/.test(src), `${file} no debe tener esperas artificiales`);
  }
});

// ---------- Proceso: sin credenciales y endpoint de salud ----------

test('process: sin DISCORD_TOKEN ni AZURE_TRANSLATOR_KEY el bot sale con error claro', (t, done) => {
  const env = { ...process.env, PORT: '34901' };
  delete env.DISCORD_TOKEN;
  delete env.AZURE_TRANSLATOR_KEY;
  execFile('node', ['index.js'], { cwd: ROOT, env, timeout: 15000 }, (err, stdout, stderr) => {
    assert.ok(err, 'debe salir con error');
    assert.equal(err.code, 1);
    assert.match(stdout + stderr, /Faltan DISCORD_TOKEN o AZURE_TRANSLATOR_KEY/);
    done();
  });
});

test('process: DRY_RUN arranca el servidor de salud y GET / responde ok', async () => {
  const port = 34902;
  const child = spawn('node', ['index.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      DISCORD_TOKEN: 'dummy',
      AZURE_TRANSLATOR_KEY: 'dummy',
      DRY_RUN: '1',
      PORT: String(port),
      DATA_DIR: tmpDir(),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    let body = null;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/`);
        body = await res.text();
        assert.equal(res.status, 200);
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
    assert.equal(body, 'ok');
  } finally {
    child.kill('SIGTERM');
  }
});
