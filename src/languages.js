// Lista de idiomas que soporta Azure Translator (códigos ISO más comunes).
// La selección de idioma en Lingua TKA es SIEMPRE por nombre o código
// explícito (p. ej. "japonés" o "ja"). NUNCA se usan banderas/emoji para
// elegir idioma: una bandera no identifica un idioma (Lingua Link tradujo
// japonés a árabe por una bandera mal mapeada) y un mismo idioma se habla
// en muchos países. Por eso /estado y /idiomas listar muestran siempre el
// código ISO + el nombre, para verificar que quedó bien.
// Los nombres se MUESTRAN siempre en el idioma propio (endónimo):
// "English", "polski", "日本語"... nunca en español. La entrada, en
// cambio, acepta el código ISO y nombres en español o inglés
// ("japonés", "japanese", "ja" resuelven a ja; se muestra "日本語").
// Junto al nombre se muestra UNA BANDERA, pero SOLO para mostrar:
// las banderas NUNCA eligen idioma (ver LANGUAGE_FLAGS abajo).
// Fuentes: lista de idiomas de Azure AI Translator (docs de Microsoft).

// code: código ISO que acepta la API de Azure.
// es: nombre en español (solo para RESOLVER lo que escribe el usuario).
// en: nombre en inglés (solo para RESOLVER lo que escribe el usuario).
// native: endónimo — nombre en el propio idioma, es lo que se MUESTRA.
export const LANGUAGES = [
  { code: 'af', es: 'Afrikáans', en: 'Afrikaans', native: 'Afrikaans' },
  { code: 'am', es: 'Amárico', en: 'Amharic', native: 'አማርኛ' },
  { code: 'ar', es: 'Árabe', en: 'Arabic', native: 'العربية' },
  { code: 'as', es: 'Asamés', en: 'Assamese', native: 'অসমীয়া' },
  { code: 'az', es: 'Azerí', en: 'Azerbaijani', native: 'Azərbaycan' },
  { code: 'ba', es: 'Bashkir', en: 'Bashkir', native: 'Башҡорт' },
  { code: 'bg', es: 'Búlgaro', en: 'Bulgarian', native: 'Български' },
  { code: 'bn', es: 'Bengalí', en: 'Bengali', native: 'বাংলা' },
  { code: 'bo', es: 'Tibetano', en: 'Tibetan', native: 'བོད་ཡིག' },
  { code: 'br', es: 'Bretón', en: 'Breton', native: 'Brezhoneg' },
  { code: 'bs', es: 'Bosnio', en: 'Bosnian', native: 'Bosanski' },
  { code: 'ca', es: 'Catalán', en: 'Catalan', native: 'Català' },
  { code: 'cs', es: 'Checo', en: 'Czech', native: 'Čeština' },
  { code: 'cy', es: 'Galés', en: 'Welsh', native: 'Cymraeg' },
  { code: 'da', es: 'Danés', en: 'Danish', native: 'dansk' },
  { code: 'de', es: 'Alemán', en: 'German', native: 'Deutsch' },
  { code: 'dv', es: 'Maldivo', en: 'Divehi', native: 'ދިވެހި' },
  { code: 'el', es: 'Griego', en: 'Greek', native: 'Ελληνικά' },
  { code: 'en', es: 'Inglés', en: 'English', native: 'English' },
  { code: 'es', es: 'Español', en: 'Spanish', native: 'español' },
  { code: 'et', es: 'Estonio', en: 'Estonian', native: 'Eesti' },
  { code: 'eu', es: 'Vasco', en: 'Basque', native: 'Euskara' },
  { code: 'fa', es: 'Persa', en: 'Persian', native: 'فارسی' },
  { code: 'fi', es: 'Finés', en: 'Finnish', native: 'suomi' },
  { code: 'fil', es: 'Filipino', en: 'Filipino', native: 'Filipino' },
  { code: 'fj', es: 'Fiyiano', en: 'Fijian', native: 'Na Vosa Vakaviti' },
  { code: 'fr', es: 'Francés', en: 'French', native: 'français' },
  { code: 'ga', es: 'Irlandés', en: 'Irish', native: 'Gaeilge' },
  { code: 'gl', es: 'Gallego', en: 'Galician', native: 'Galego' },
  { code: 'gu', es: 'Guyaratí', en: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'ha', es: 'Hausa', en: 'Hausa', native: 'Hausa' },
  { code: 'he', es: 'Hebreo', en: 'Hebrew', native: 'עברית' },
  { code: 'hi', es: 'Hindi', en: 'Hindi', native: 'हिन्दी' },
  { code: 'hr', es: 'Croata', en: 'Croatian', native: 'Hrvatski' },
  { code: 'hsb', es: 'Alto sorabo', en: 'Upper Sorbian', native: 'Hornjoserbšćina' },
  { code: 'ht', es: 'Criollo haitiano', en: 'Haitian Creole', native: 'Kreyòl Ayisyen' },
  { code: 'hu', es: 'Húngaro', en: 'Hungarian', native: 'Magyar' },
  { code: 'hy', es: 'Armenio', en: 'Armenian', native: 'Հայերեն' },
  { code: 'id', es: 'Indonesio', en: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ig', es: 'Igbo', en: 'Igbo', native: 'Igbo' },
  { code: 'is', es: 'Islandés', en: 'Icelandic', native: 'Íslenska' },
  { code: 'it', es: 'Italiano', en: 'Italian', native: 'italiano' },
  { code: 'iu', es: 'Inuktitut', en: 'Inuktitut', native: 'ᐃᓄᒃᑎᑐᑦ' },
  { code: 'ja', es: 'Japonés', en: 'Japanese', native: '日本語' },
  { code: 'ka', es: 'Georgiano', en: 'Georgian', native: 'ქართული' },
  { code: 'kk', es: 'Kazajo', en: 'Kazakh', native: 'Қазақша' },
  { code: 'km', es: 'Jemer', en: 'Khmer', native: 'ខ្មែរ' },
  { code: 'kmr', es: 'Kurdo (kurmanyi)', en: 'Kurdish (Northern)', native: 'Kurdî' },
  { code: 'kn', es: 'Canarés', en: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ko', es: 'Coreano', en: 'Korean', native: '한국어' },
  { code: 'ks', es: 'Cachemiro', en: 'Kashmiri', native: 'کٲشُر' },
  { code: 'ku', es: 'Kurdo (sorani)', en: 'Kurdish (Central)', native: 'کوردی' },
  { code: 'ky', es: 'Kirguís', en: 'Kyrgyz', native: 'Кыргызча' },
  { code: 'lb', es: 'Luxemburgués', en: 'Luxembourgish', native: 'Lëtzebuergesch' },
  { code: 'lo', es: 'Laosiano', en: 'Lao', native: 'ລາວ' },
  { code: 'lt', es: 'Lituano', en: 'Lithuanian', native: 'Lietuvių' },
  { code: 'lv', es: 'Letón', en: 'Latvian', native: 'Latviešu' },
  { code: 'mg', es: 'Malgache', en: 'Malagasy', native: 'Malagasy' },
  { code: 'mi', es: 'Maorí', en: 'Māori', native: 'Te Reo Māori' },
  { code: 'mk', es: 'Macedonio', en: 'Macedonian', native: 'Македонски' },
  { code: 'ml', es: 'Malabar', en: 'Malayalam', native: 'മലയാളം' },
  { code: 'mn', es: 'Mongol', en: 'Mongolian', native: 'Монгол' },
  { code: 'mni', es: 'Manipuri', en: 'Manipuri', native: 'মণিপুরী' },
  { code: 'mr', es: 'Maratí', en: 'Marathi', native: 'मराठी' },
  { code: 'ms', es: 'Malayo', en: 'Malay', native: 'Bahasa Melayu' },
  { code: 'mt', es: 'Maltés', en: 'Maltese', native: 'Malti' },
  { code: 'mww', es: 'Hmong Daw', en: 'Hmong Daw', native: 'Hmoob Daw' },
  { code: 'my', es: 'Birmano', en: 'Burmese', native: 'မြန်မာ' },
  { code: 'nb', es: 'Noruego (bokmål)', en: 'Norwegian Bokmål', native: 'norsk bokmål' },
  { code: 'ne', es: 'Nepalí', en: 'Nepali', native: 'नेपाली' },
  { code: 'nl', es: 'Neerlandés', en: 'Dutch', native: 'Nederlands' },
  { code: 'no', es: 'Noruego', en: 'Norwegian', native: 'Norsk' },
  { code: 'ns', es: 'Sesoto del norte', en: 'Northern Sotho', native: 'Sepedi' },
  { code: 'or', es: 'Oriya', en: 'Odia', native: 'ଓଡ଼ିଆ' },
  { code: 'otq', es: 'Otomí de Querétaro', en: 'Querétaro Otomi', native: 'Hñäñho' },
  { code: 'pa', es: 'Panyabí', en: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'pl', es: 'Polaco', en: 'Polish', native: 'polski' },
  { code: 'prs', es: 'Darí', en: 'Dari', native: 'دری' },
  { code: 'ps', es: 'Pastún', en: 'Pashto', native: 'پښتو' },
  { code: 'pt', es: 'Portugués', en: 'Portuguese', native: 'português' },
  { code: 'ro', es: 'Rumano', en: 'Romanian', native: 'română' },
  { code: 'ru', es: 'Ruso', en: 'Russian', native: 'русский' },
  { code: 'sk', es: 'Eslovaco', en: 'Slovak', native: 'Slovenčina' },
  { code: 'sl', es: 'Esloveno', en: 'Slovenian', native: 'Slovenščina' },
  { code: 'sm', es: 'Samoano', en: 'Samoan', native: 'Gagana Samoa' },
  { code: 'sq', es: 'Albanés', en: 'Albanian', native: 'Shqip' },
  { code: 'sr-Cyrl', es: 'Serbio (cirílico)', en: 'Serbian (Cyrillic)', native: 'Српски' },
  { code: 'sr-Latn', es: 'Serbio (latino)', en: 'Serbian (Latin)', native: 'Srpski' },
  { code: 'sv', es: 'Sueco', en: 'Swedish', native: 'svenska' },
  { code: 'sw', es: 'Suajili', en: 'Swahili', native: 'Kiswahili' },
  { code: 'ta', es: 'Tamil', en: 'Tamil', native: 'தமிழ்' },
  { code: 'te', es: 'Telugú', en: 'Telugu', native: 'తెలుగు' },
  { code: 'th', es: 'Tailandés', en: 'Thai', native: 'ไทย' },
  { code: 'ti', es: 'Tigriña', en: 'Tigrinya', native: 'ትግርኛ' },
  { code: 'to', es: 'Tongano', en: 'Tongan', native: 'Lea fakatonga' },
  { code: 'tr', es: 'Turco', en: 'Turkish', native: 'Türkçe' },
  { code: 'ty', es: 'Tahitiano', en: 'Tahitian', native: 'Reo Tahiti' },
  { code: 'ug', es: 'Uigur', en: 'Uyghur', native: 'ئۇيغۇرچە' },
  { code: 'uk', es: 'Ucraniano', en: 'Ukrainian', native: 'українська' },
  { code: 'ur', es: 'Urdu', en: 'Urdu', native: 'اردو' },
  { code: 'uz', es: 'Uzbeko', en: 'Uzbek', native: "O'zbek" },
  { code: 'vi', es: 'Vietnamita', en: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'xh', es: 'Xhosa', en: 'Xhosa', native: 'isiXhosa' },
  { code: 'yi', es: 'Yidis', en: 'Yiddish', native: 'ייִדיש' },
  { code: 'yo', es: 'Yoruba', en: 'Yoruba', native: 'Yorùbá' },
  { code: 'yua', es: 'Maya yucateco', en: 'Yucatec Maya', native: "Maya'" },
  { code: 'yue', es: 'Cantonés', en: 'Cantonese', native: '粵語' },
  { code: 'zh-Hans', es: 'Chino simplificado', en: 'Chinese (Simplified)', native: '中文' },
  { code: 'zh-Hant', es: 'Chino tradicional', en: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'zu', es: 'Zulú', en: 'Zulu', native: 'isiZulu' },
];

// Banderas SOLO para MOSTRAR, nunca para elegir idioma. Una bandera no
// identifica un idioma (Lingua Link tradujo japonés a árabe por una
// bandera mal mapeada) y un mismo idioma se habla en muchos países: por
// eso la resolución de idiomas (resolveLanguage) ignora por completo
// los emoji de bandera. La bandera es solo la marca visual convencional
// del idioma junto a su endónimo. Solo los 25 idiomas por defecto tienen
// bandera asignada; cualquier otro idioma se muestra con su endónimo y
// SIN bandera (nunca se inventa una).
const LANGUAGE_FLAGS = {
  es: '🇪🇸', en: '🇬🇧', pl: '🇵🇱', ja: '🇯🇵', fr: '🇫🇷', de: '🇩🇪', it: '🇮🇹',
  'zh-Hans': '🇨🇳', ko: '🇰🇷', tr: '🇹🇷', ro: '🇷🇴', pt: '🇵🇹', ru: '🇷🇺',
  uk: '🇺🇦', ar: '🇸🇦', hi: '🇮🇳', id: '🇮🇩', vi: '🇻🇳', th: '🇹🇭', ms: '🇲🇾',
  nl: '🇳🇱', sv: '🇸🇪', da: '🇩🇰', fi: '🇫🇮', nb: '🇳🇴',
};

// Alias comunes: variantes de código y nombres alternativos que la gente
// escribe (sin tildes, en español o inglés). Clave normalizada -> código.
const ALIASES = {
  'zh-cn': 'zh-Hans', 'zh-tw': 'zh-Hant', 'zh': 'zh-Hans', 'cn': 'zh-Hans',
  'chino': 'zh-Hans', 'chinese': 'zh-Hans', 'mandarin': 'zh-Hans', 'mandarín': 'zh-Hans',
  'cantones': 'yue', 'cantonese': 'yue',
  'holandes': 'nl', 'holandés': 'nl', 'dutch': 'nl', 'flamenco': 'nl',
  'farsi': 'fa', 'persa': 'fa',
  'serbio': 'sr-Latn', 'serbian': 'sr-Latn',
  'kurdo': 'kmr', 'kurdish': 'kmr',
  'noruego': 'nb', 'norwegian': 'nb',
  'tagalo': 'fil', 'tagalog': 'fil',
  'espanol': 'es', 'spanish': 'es',
  'ingles': 'en', 'english': 'en',
  'polaco': 'pl', 'polish': 'pl',
  'frances': 'fr', 'french': 'fr',
  'aleman': 'de', 'german': 'de',
  'italiano': 'it', 'italian': 'it',
  'japones': 'ja', 'japanese': 'ja',
  'coreano': 'ko', 'korean': 'ko',
  'turco': 'tr', 'turkish': 'tr',
  'rumano': 'ro', 'romanian': 'ro',
  'ruso': 'ru', 'russian': 'ru',
  'arabe': 'ar', 'arabic': 'ar',
  'portugues': 'pt', 'portuguese': 'pt',
  'ucraniano': 'uk', 'ukrainian': 'uk',
  'griego': 'el', 'greek': 'el',
  'sueco': 'sv', 'swedish': 'sv',
  'checo': 'cs', 'czech': 'cs',
  'hungaro': 'hu', 'hungarian': 'hu',
  'fines': 'fi', 'finnish': 'fi',
  'danes': 'da', 'danish': 'da',
  'croata': 'hr', 'croatian': 'hr',
  'bulgaro': 'bg', 'bulgarian': 'bg',
  'catalan': 'ca', 'vasco': 'eu', 'basque': 'eu',
  'gallego': 'gl', 'galician': 'gl',
  'irlandes': 'ga', 'irish': 'ga',
  'islandes': 'is', 'icelandic': 'is',
  'leton': 'lv', 'latvian': 'lv',
  'lituano': 'lt', 'lithuanian': 'lt',
  'eslovaco': 'sk', 'slovak': 'sk',
  'esloveno': 'sl', 'slovenian': 'sl',
  'estonio': 'et', 'estonian': 'et',
  'albanes': 'sq', 'albanian': 'sq',
  'armenio': 'hy', 'armenian': 'hy',
  'georgiano': 'ka', 'georgian': 'ka',
  'malayo': 'ms', 'malay': 'ms',
  'suajili': 'sw', 'swahili': 'sw',
  'tailandes': 'th', 'thai': 'th',
  'vietnamita': 'vi', 'vietnamese': 'vi',
  'indonesio': 'id', 'indonesian': 'id',
  'hebreo': 'he', 'hebrew': 'he',
  'bengali': 'bn', 'tamil': 'ta', 'telugu': 'te',
  'marathi': 'mr', 'punjabi': 'pa', 'nepali': 'ne',
  'lao': 'lo', 'khmer': 'km', 'burmese': 'my',
  'mongolian': 'mn', 'mongol': 'mn',
  'kazakh': 'kk', 'kazajo': 'kk',
  'kyrgyz': 'ky', 'kirguis': 'ky',
  'uzbek': 'uz', 'uzbeko': 'uz',
  'hindi': 'hi', 'urdu': 'ur',
  'filipino': 'fil',
};

// Quita tildes y pasa a minúsculas para comparar nombres sin importar
// acentos ni mayúsculas ("Japonés", "japones" y "JAPONES" son lo mismo).
function normalize(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code.toLowerCase(), l]));

/** Devuelve la entrada de idioma para un código ISO, o null. */
export function getLanguage(code) {
  if (!code) return null;
  return BY_CODE.get(String(code).trim().toLowerCase()) || null;
}

/** ¿Es un código ISO válido de Azure Translator? */
export function isValidCode(code) {
  return getLanguage(code) !== null;
}

/**
 * Resuelve lo que escribió el usuario (código ISO o nombre en español o
 * inglés) a una entrada de idioma. Devuelve null si no es válido.
 * Ejemplos: "ja" -> japonés, "japonés" -> ja, "Japanese" -> ja,
 * "zh-cn" -> zh-Hans, "chino" -> zh-Hans.
 */
export function resolveLanguage(input) {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  // 1) Código ISO exacto (insensible a mayúsculas).
  const byCode = getLanguage(raw);
  if (byCode) return byCode;
  const norm = normalize(raw);
  // 2) Alias conocidos.
  if (ALIASES[norm]) return getLanguage(ALIASES[norm]);
  // 3) Nombre en español, inglés o nativo (sin tildes).
  for (const lang of LANGUAGES) {
    if (normalize(lang.es) === norm || normalize(lang.en) === norm || normalize(lang.native) === norm) {
      return lang;
    }
  }
  return null;
}

/**
 * Bandera (emoji) de un idioma, SOLO para mostrar. Devuelve '' si el
 * idioma no tiene bandera asignada (fuera de los 25 por defecto) o el
 * código no existe. Nunca se inventa una bandera.
 */
export function languageFlag(code) {
  const lang = getLanguage(code);
  if (!lang) return '';
  return LANGUAGE_FLAGS[lang.code] || '';
}

/**
 * Marca corta de un idioma para las etiquetas de traducción: la bandera
 * si hay una asignada; si no, el endónimo (nunca se inventa una bandera).
 * Si el código no está en la lista, el código en mayúsculas.
 */
export function languageMark(code) {
  const flag = languageFlag(code);
  if (flag) return flag;
  const lang = getLanguage(code);
  return lang ? lang.native : String(code).toUpperCase();
}

/**
 * Etiqueta para mostrar un idioma: "🇯🇵 日本語 (ja)" — bandera +
 * endónimo + código ISO. Si el idioma no tiene bandera asignada, solo
 * endónimo + código ("粵語 (yue)"). Si el código no está en la lista
 * (sin endónimo conocido), se muestra el código en mayúsculas.
 */
export function languageLabel(code) {
  const lang = getLanguage(code);
  if (!lang) return String(code).toUpperCase();
  const flag = languageFlag(code);
  return flag ? `${flag} ${lang.native} (${lang.code})` : `${lang.native} (${lang.code})`;
}

/**
 * Sugerencias para autocompletado: idiomas cuyo código o nombre contiene
 * lo escrito. Si se pasa `first` (lista de códigos), esos aparecen primero.
 * Devuelve como máximo 25 entradas { name, value } para Discord.
 */
export function suggestLanguages(query, first = []) {
  const q = normalize(query);
  const firstOrder = new Map(first.map((c, i) => [String(c).toLowerCase(), i]));
  const scored = LANGUAGES.map((lang) => {
    const hay = [lang.code, lang.es, lang.en, lang.native].map(normalize).join(' ');
    let score = 0;
    if (firstOrder.has(lang.code.toLowerCase())) score += 100 - firstOrder.get(lang.code.toLowerCase());
    if (!q) score += 1;
    else if (normalize(lang.code) === q || normalize(lang.es) === q || normalize(lang.en) === q) score += 50;
    else if (hay.startsWith(q)) score += 20;
    else if (hay.includes(q)) score += 10;
    else score = -1; // no coincide
    return { lang, score };
  }).filter((s) => s.score >= 0);
  scored.sort((a, b) => b.score - a.score || a.lang.es.localeCompare(b.lang.es));
  return scored.slice(0, 25).map(({ lang }) => ({
    name: languageLabel(lang.code),
    value: lang.code,
  }));
}
