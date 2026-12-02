// Persistencia en disco: configuración, idiomas por usuario, DM automático
// y uso mensual.
// Todo vive en data/ (config.json, user-languages.json, dm-auto.json,
// usage.json).
// OJO: en Render Free el sistema de archivos es efímero: cada despliegue
// borra data/. Por eso la configuración se siembra desde variables de
// entorno (TRANSLATE_CHANNELS, TRANSLATE_LANGUAGES, LANGUAGE_LIMIT) cuando
// aún no existe el archivo, y el admin debe mantener esas variables
// actualizadas con la lista final (ver README).

import fs from 'node:fs';
import path from 'node:path';
import { getLanguage } from './languages.js';

// Cuota del plan gratuito F0 de Azure Translator: 2.000.000 caracteres/mes.
export const QUOTA_MONTHLY = 2_000_000;
// El bot deja de traducir automáticamente al llegar a 1.900.000 (margen).
export const CAP_CHARS = 1_900_000;
// Aviso único en el primer canal configurado al llegar al 80%.
export const WARN_AT = 1_600_000;

export const DEFAULT_LANGUAGES = ['es', 'en', 'pl', 'ja', 'fr', 'de', 'it', 'zh-Hans', 'ko', 'tr', 'ro', 'pt', 'ru', 'uk', 'ar', 'hi', 'id', 'vi', 'th', 'ms', 'nl', 'sv', 'da', 'fi', 'nb'];
export const DEFAULT_LANGUAGE_LIMIT = 25;
export const MODES = ['repost', 'respuesta'];

function monthKey(date = new Date()) {
  return date.toISOString().slice(0, 7); // "YYYY-MM" (UTC)
}

function parseIdList(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function createStore(dataDir) {
  const dir = dataDir || process.env.DATA_DIR || path.join(process.cwd(), 'data');
  const configPath = path.join(dir, 'config.json');
  const usersPath = path.join(dir, 'user-languages.json');
  const dmAutoPath = path.join(dir, 'dm-auto.json');
  const usagePath = path.join(dir, 'usage.json');

  function ensureDir() {
    fs.mkdirSync(dir, { recursive: true });
  }

  function readJson(file, fallback) {
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return fallback;
    }
  }

  function writeJson(file, data) {
    ensureDir();
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  }

  // ---- Configuración general (canales, modos, idiomas, límite, vínculos) ----

  function seedConfig() {
    const channels = parseIdList(process.env.TRANSLATE_CHANNELS)
      .map((id) => ({ id, mode: 'repost' }));
    const languages = parseIdList(process.env.TRANSLATE_LANGUAGES)
      .map((c) => getLanguage(c)?.code)
      .filter(Boolean);
    const limit = Number.parseInt(process.env.LANGUAGE_LIMIT || '', 10);
    return {
      channels,
      languages: languages.length ? [...new Set(languages)] : [...DEFAULT_LANGUAGES],
      languageLimit: Number.isFinite(limit) && limit >= 1 ? limit : DEFAULT_LANGUAGE_LIMIT,
      links: [],
    };
  }

  function normalizeConfig(raw) {
    const cfg = raw && typeof raw === 'object' ? raw : {};
    const channels = Array.isArray(cfg.channels)
      ? cfg.channels
          .map((c) => (typeof c === 'string' ? { id: c, mode: 'repost' } : c))
          .filter((c) => c && typeof c.id === 'string')
          .map((c) => ({ id: c.id, mode: MODES.includes(c.mode) ? c.mode : 'repost' }))
      : [];
    const languages = Array.isArray(cfg.languages)
      ? [...new Set(cfg.languages.map((c) => getLanguage(c)?.code).filter(Boolean))]
      : [...DEFAULT_LANGUAGES];
    const limit = Number.isFinite(cfg.languageLimit) && cfg.languageLimit >= 1
      ? Math.floor(cfg.languageLimit) : DEFAULT_LANGUAGE_LIMIT;
    const links = Array.isArray(cfg.links)
      ? cfg.links.filter((l) => l && l.a && l.b && l.langA && l.langB)
          .map((l) => ({ a: String(l.a), langA: String(l.langA), b: String(l.b), langB: String(l.langB) }))
      : [];
    return {
      channels,
      languages: languages.length ? languages : [...DEFAULT_LANGUAGES],
      languageLimit: limit,
      links,
    };
  }

  function loadConfig() {
    const raw = readJson(configPath, null);
    if (raw === null) {
      const seeded = seedConfig();
      writeJson(configPath, seeded);
      return seeded;
    }
    return normalizeConfig(raw);
  }

  function saveConfig(cfg) {
    writeJson(configPath, cfg);
  }

  function getChannels() {
    return loadConfig().channels;
  }

  function getChannel(channelId) {
    return loadConfig().channels.find((c) => c.id === String(channelId)) || null;
  }

  function addChannel(channelId) {
    const cfg = loadConfig();
    const id = String(channelId);
    if (cfg.channels.some((c) => c.id === id)) return { ok: false, error: 'exists' };
    cfg.channels.push({ id, mode: 'repost' });
    saveConfig(cfg);
    return { ok: true };
  }

  function removeChannel(channelId) {
    const cfg = loadConfig();
    const id = String(channelId);
    const before = cfg.channels.length;
    cfg.channels = cfg.channels.filter((c) => c.id !== id);
    // Quitar también los vínculos de ese canal, si los tenía.
    cfg.links = cfg.links.filter((l) => l.a !== id && l.b !== id);
    saveConfig(cfg);
    return { ok: before !== cfg.channels.length };
  }

  function setChannelMode(channelId, mode) {
    if (!MODES.includes(mode)) return { ok: false, error: 'mode' };
    const cfg = loadConfig();
    const ch = cfg.channels.find((c) => c.id === String(channelId));
    if (!ch) return { ok: false, error: 'not-found' };
    ch.mode = mode;
    saveConfig(cfg);
    return { ok: true };
  }

  // ---- Idiomas destino configurables ----

  function getLanguages() {
    return loadConfig().languages;
  }

  function getLanguageLimit() {
    return loadConfig().languageLimit;
  }

  function addLanguage(code) {
    const lang = getLanguage(code);
    if (!lang) return { ok: false, error: 'invalid' };
    const cfg = loadConfig();
    if (cfg.languages.includes(lang.code)) return { ok: false, error: 'exists' };
    if (cfg.languages.length >= cfg.languageLimit) {
      return { ok: false, error: 'limit', limit: cfg.languageLimit };
    }
    cfg.languages.push(lang.code);
    saveConfig(cfg);
    return { ok: true, code: lang.code };
  }

  function removeLanguage(code) {
    const lang = getLanguage(code);
    if (!lang) return { ok: false, error: 'invalid' };
    const cfg = loadConfig();
    if (!cfg.languages.includes(lang.code)) return { ok: false, error: 'not-found' };
    if (cfg.languages.length <= 1) return { ok: false, error: 'last' };
    cfg.languages = cfg.languages.filter((c) => c !== lang.code);
    saveConfig(cfg);
    return { ok: true, code: lang.code };
  }

  // Reemplazar la lista completa de idiomas destino de una vez
  // (lo que elige el admin en el menú de /idiomas menu). Se respeta
  // el límite y debe quedar al menos un idioma.
  function setLanguages(codes) {
    const cfg = loadConfig();
    const wanted = [...new Set((codes || []).map((c) => getLanguage(c)?.code).filter(Boolean))];
    if (!wanted.length) return { ok: false, error: 'empty' };
    if (wanted.length > cfg.languageLimit) return { ok: false, error: 'limit', limit: cfg.languageLimit };
    cfg.languages = wanted;
    saveConfig(cfg);
    return { ok: true, languages: wanted };
  }

  function setLanguageLimit(n) {
    const cfg = loadConfig();
    if (!Number.isFinite(n) || n < 1) return { ok: false, error: 'invalid' };
    cfg.languageLimit = Math.floor(n);
    saveConfig(cfg);
    // Si la lista ya tiene más idiomas que el nuevo límite, se avisa pero
    // no se borra nada: solo se bloquea agregar más hasta quitar alguno.
    const warning = cfg.languages.length > cfg.languageLimit;
    return { ok: true, warning, count: cfg.languages.length, limit: cfg.languageLimit };
  }

  // ---- Canales vinculados (reflejo bilingüe) ----

  function getLinks() {
    return loadConfig().links;
  }

  // Devuelve el vínculo visto desde un canal: a qué otro canal va y en qué
  // idioma está cada lado. null si el canal no está vinculado.
  function getLinkFor(channelId) {
    const id = String(channelId);
    const link = loadConfig().links.find((l) => l.a === id || l.b === id);
    if (!link) return null;
    if (link.a === id) return { otherId: link.b, myLang: link.langA, otherLang: link.langB };
    return { otherId: link.a, myLang: link.langB, otherLang: link.langA };
  }

  function addLink(a, langA, b, langB) {
    const cfg = loadConfig();
    const idA = String(a);
    const idB = String(b);
    if (idA === idB) return { ok: false, error: 'same' };
    if (!getLanguage(langA) || !getLanguage(langB)) return { ok: false, error: 'invalid-lang' };
    if (cfg.links.some((l) => [l.a, l.b].includes(idA) || [l.a, l.b].includes(idB))) {
      return { ok: false, error: 'already-linked' };
    }
    cfg.links.push({ a: idA, langA: getLanguage(langA).code, b: idB, langB: getLanguage(langB).code });
    saveConfig(cfg);
    return { ok: true };
  }

  function removeLink(channelId) {
    const cfg = loadConfig();
    const id = String(channelId);
    const before = cfg.links.length;
    cfg.links = cfg.links.filter((l) => l.a !== id && l.b !== id);
    saveConfig(cfg);
    return { ok: before !== cfg.links.length };
  }

  // ---- Idioma preferido por usuario (/mi-idioma) ----

  function getUserLanguages() {
    const raw = readJson(usersPath, {});
    return raw && typeof raw === 'object' ? raw : {};
  }

  function getUserLanguage(userId) {
    return getUserLanguages()[String(userId)] || null;
  }

  function setUserLanguage(userId, code) {
    const users = getUserLanguages();
    const id = String(userId);
    if (code === null) {
      delete users[id];
    } else {
      const lang = getLanguage(code);
      if (!lang) return { ok: false, error: 'invalid' };
      users[id] = lang.code;
    }
    writeJson(usersPath, users);
    return { ok: true };
  }

  // ---- Traducción automática por DM (/dm-auto) ----
  // Archivo dm-auto.json: { enabled: [userId...], failed: [userId...] }
  // enabled: usuarios con /dm-auto activado (opt-in, por defecto apagado).
  // failed: usuarios a los que se les desactivó solo porque el MD falló
  // (tienen los MD cerrados); se les avisa la próxima vez que usen
  // /mi-idioma y el aviso se muestra una sola vez.

  function loadDmAuto() {
    const raw = readJson(dmAutoPath, null);
    if (!raw || typeof raw !== 'object') return { enabled: [], failed: [] };
    const clean = (v) => (Array.isArray(v) ? [...new Set(v.map(String))] : []);
    return { enabled: clean(raw.enabled), failed: clean(raw.failed) };
  }

  function saveDmAuto(dm) {
    writeJson(dmAutoPath, { enabled: dm.enabled, failed: dm.failed });
  }

  function getDmAuto(userId) {
    return loadDmAuto().enabled.includes(String(userId));
  }

  function getDmAutoUsers() {
    return loadDmAuto().enabled;
  }

  function setDmAuto(userId, on) {
    const dm = loadDmAuto();
    const id = String(userId);
    if (on) {
      if (!dm.enabled.includes(id)) dm.enabled.push(id);
      // Al reactivarlo, un aviso de fallo anterior ya no aplica.
      dm.failed = dm.failed.filter((u) => u !== id);
    } else {
      dm.enabled = dm.enabled.filter((u) => u !== id);
    }
    saveDmAuto(dm);
    return { ok: true };
  }

  // Desactiva el /dm-auto de un usuario porque su MD falló (MD cerrados)
  // y deja el aviso pendiente para la próxima vez que use /mi-idioma.
  function markDmFailed(userId) {
    const dm = loadDmAuto();
    const id = String(userId);
    dm.enabled = dm.enabled.filter((u) => u !== id);
    if (!dm.failed.includes(id)) dm.failed.push(id);
    saveDmAuto(dm);
    return { ok: true };
  }

  // Devuelve true (una sola vez) si el usuario tiene un aviso de fallo
  // pendiente, y lo borra.
  function takeDmFailed(userId) {
    const dm = loadDmAuto();
    const id = String(userId);
    const had = dm.failed.includes(id);
    if (had) {
      dm.failed = dm.failed.filter((u) => u !== id);
      saveDmAuto(dm);
    }
    return had;
  }

  // ---- Uso mensual de Azure ----

  function loadUsage() {
    const raw = readJson(usagePath, null);
    const month = monthKey();
    if (!raw || raw.month !== month) {
      const fresh = { month, chars: 0, warned80: false };
      writeJson(usagePath, fresh);
      return fresh;
    }
    return {
      month: raw.month,
      chars: Number.isFinite(raw.chars) ? raw.chars : 0,
      warned80: Boolean(raw.warned80),
    };
  }

  function saveUsage(u) {
    writeJson(usagePath, u);
  }

  function getUsage() {
    return loadUsage();
  }

  // Suma caracteres y devuelve el total nuevo y si se acaba de cruzar el 80%.
  function addChars(n) {
    const u = loadUsage();
    const wasBelow = u.chars < WARN_AT;
    u.chars += Math.max(0, Math.floor(n));
    const crossed80 = wasBelow && u.chars >= WARN_AT;
    saveUsage(u);
    return { total: u.chars, crossed80 };
  }

  function markWarned80() {
    const u = loadUsage();
    u.warned80 = true;
    saveUsage(u);
  }

  return {
    loadConfig, saveConfig,
    getChannels, getChannel, addChannel, removeChannel, setChannelMode,
    getLanguages, getLanguageLimit, addLanguage, removeLanguage, setLanguages, setLanguageLimit,
    getLinks, getLinkFor, addLink, removeLink,
    getUserLanguage, setUserLanguage,
    getDmAuto, getDmAutoUsers, setDmAuto, markDmFailed, takeDmFailed,
    getUsage, addChars, markWarned80,
    monthKey,
  };
}

// Instancia por defecto (la que usa el bot).
export const store = createStore();
