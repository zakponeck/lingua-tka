# Lingua TKA

Bot de Discord para el servidor **TKA** que traduce automáticamente lo que
escriben los miembros. Motor: **Microsoft Translator (Azure AI Translator,
plan gratuito F0: 2.000.000 caracteres/mes)**, mucho más que el límite de
MohCitrus (6.000 caracteres/semana).

Repositorio: `zakponeck/lingua-tka` · Stack: Node.js + discord.js v14
(mismo stack que VoxBot).

## Qué hace

### Traducción automática por canal

El admin agrega canales con `/canal agregar`. Cada canal tiene su propio
**modo** (`/canal modo`), por defecto `repost`:

| Modo | Cómo funciona |
| --- | --- |
| `repost` (estilo MohCitrus) | Detecta el idioma, traduce a los idiomas destino configurados (excepto el origen), **borra** el mensaje original y lo **re-publica por webhook con el nombre y avatar del autor**, con el texto original y las traducciones. Cada traducción va etiquetada con el nombre del autor y la bandera del idioma de esa traducción (p. ej. `Anufa 🇬🇧: Hello everyone`). Los archivos adjuntos también se re-suben. |
| `respuesta` (estilo Lingua Link, rápido) | **No borra nada.** Responde de inmediato al mensaje con una respuesta compacta que trae las traducciones (excepto el origen), cada una etiquetada con el nombre del autor y la bandera del idioma de esa traducción (p. ej. `Anufa 🇵🇱: Dzień dobry`). |

- Se ignoran los mensajes de bots (incluido el propio bot), los webhooks y
  los comandos escritos como texto.
- Si Azure no detecta el idioma con confianza suficiente, el mensaje se
  deja tal cual (no se borra nada).
- Si el mensaje solo trae un enlace o archivos sin texto, no hay nada que
  traducir en modo automático (los archivos se reflejan solo si el canal
  está vinculado, ver abajo).

### Canales vinculados (reflejo en grupo, como Lingua Link)

Varios canales como versiones en distintos idiomas del mismo canal:
un mensaje en cualquiera se traduce y se refleja en todos los demás,
cada uno en su idioma, con sus archivos (imágenes, videos).

```
/canal vincular #chat-es español #chat-en English
/canal vincular #chat-es español #chat-ja japonés
```

- Cuando alguien escribe en un canal vinculado, el bot traduce el texto al
  idioma del otro canal y lo publica allí, **junto con TODOS los archivos
  adjuntos** (imágenes, videos y demás), re-subiéndolos para que se vean
  dentro del mensaje. Funciona en ambos sentidos (A→B y B→A).
  **Sin banderas ni etiquetas en el espejo:** el mensaje se publica tal
  cual, como la persona, en el idioma de ese canal (p. ej. solo
  `Dzień dobry`, sin `Anufa 🇵🇱:` ni nombre de idioma) — cada canal ya
  está en su idioma, así que no hay nada que etiquetar. Esto vale para
  texto y para archivos espejo.
- Si el mensaje solo trae archivos sin texto, igual refleja los archivos
  con una nota de quién lo publicó.
- Los archivos se re-suben descargándolos de su URL de Discord y
  enviándolos de nuevo como adjuntos (no solo pegar la URL como texto).
  Si un archivo es demasiado grande para re-subirlo (límite de Discord,
  por defecto 8 MB, configurable con `MAX_MIRROR_BYTES`), se publica su
  enlace como respaldo y se indica que no se pudo re-subir.
- Los vínculos son **independientes** del modo repost/respuesta: un canal
  puede tener a la vez modo de auto-traducción y un vínculo, o solo uno
  de los dos.
- `/canal desvincular <canal>` quita el vínculo. `/canal listar` muestra
  canales, modos y vínculos.

### Idiomas: por nombre o código, nunca por banderas

La selección de idioma es **siempre por nombre o código explícito**
(p. ej. "japonés" o "ja"). **Nunca se usan banderas/emoji para elegir
idioma**: una bandera no identifica un idioma (Lingua Link tradujo
japonés a árabe por una bandera mal mapeada) y un mismo idioma se habla
en muchos países. Las banderas son **solo para mostrarse**: junto al
nombre del idioma en las listas y comandos (`/estado`, `/idiomas
listar`, `/mi-idioma`, autocompletado, confirmaciones) aparece la
bandera + el nombre en el propio idioma (endónimo) + el código ISO
(p. ej. `🇵🇱 polski (pl)`), para verificar que quedó bien. La entrada
acepta el código y nombres en español o inglés ("japonés", "japanese",
"ja"), pero lo que se muestra es siempre bandera + endónimo
("🇯🇵 日本語 (ja)").

**Dónde aparecen banderas en las traducciones:** solo donde varias
traducciones salen juntas en un mismo chat — la traducción automática
en canales normales no vinculados (modos `repost` y `respuesta`), la
salida de `/traducir` y las traducciones por DM (`/dm-auto`). Ahí cada
traducción se etiqueta con el **nombre del autor y la bandera del idioma
de esa traducción** (p. ej. `Anufa 🇬🇧: Hello everyone`,
`Anufa 🇵🇱: Dzień dobry`), en vez del nombre del idioma. Si un idioma
no tiene bandera asignada (fuera de los 25 por defecto), la etiqueta usa
su endónimo (p. ej. `Anufa 粵語: ...`); nunca se inventa una bandera.

**Dónde NO aparecen banderas:** en los **canales vinculados** (estilo
Lingua Link, p. ej. `#🇪🇸・general ↔ #🇵🇱・general ↔ #🇯🇵・general`), el
mensaje espejo se publica como la persona en el idioma de ese canal,
sin bandera y sin nombre de idioma — solo el texto traducido.

### Idiomas destino configurables

Por defecto, **25 idiomas** (bandera + nombre en su propio idioma —
endónimo): 🇪🇸 español (`es`), 🇬🇧 English (`en`), 🇵🇱 polski (`pl`),
🇯🇵 日本語 (`ja`), 🇫🇷 français (`fr`), 🇩🇪 Deutsch (`de`),
🇮🇹 italiano (`it`), 🇨🇳 中文 (`zh-Hans`), 🇰🇷 한국어 (`ko`),
🇹🇷 Türkçe (`tr`), 🇷🇴 română (`ro`), 🇵🇹 português (`pt`),
🇷🇺 русский (`ru`), 🇺🇦 українська (`uk`), 🇸🇦 العربية (`ar`),
🇮🇳 हिन्दी (`hi`), 🇮🇩 Bahasa Indonesia (`id`), 🇻🇳 Tiếng Việt (`vi`),
🇹🇭 ไทย (`th`), 🇲🇾 Bahasa Melayu (`ms`), 🇳🇱 Nederlands (`nl`),
🇸🇪 svenska (`sv`), 🇩🇰 dansk (`da`), 🇫🇮 suomi (`fi`) y
🇳🇴 norsk bokmål (`nb`). Son los 11 idiomas de VoxBot más
14 más (português, русский, українська, العربية, हिन्दी,
Bahasa Indonesia, Tiếng Việt, ไทย, Bahasa Melayu, Nederlands, svenska,
dansk, suomi y norsk bokmål).

El admin puede agregar **cualquier idioma que soporte Azure Translator**
(con `/idiomas agregar <nombre o código>`), quitar con
`/idiomas quitar`, ver la lista con `/idiomas listar` y fijar el máximo
de idiomas con `/idiomas limite <número>` (mínimo 1, **por defecto 25**).
Si la lista ya tiene más idiomas que el nuevo límite, se avisa y no se
pueden agregar más hasta quitar alguno (no se borra nada).
Los canales vinculados también aceptan cualquier idioma de esa lista.

### Traducción por DM, por persona (`/dm-auto`)

**Limitación de Discord (importante):** en un canal compartido todos ven
lo mismo, así que el bot **no puede** mostrar el mismo mensaje en
distintos idiomas a distintas personas. La vía por persona es el **MD**:
cada usuario elige su idioma con `/mi-idioma` y activa `/dm-auto on`
(opt-in, por defecto apagado), y el bot le manda por MD la traducción
de cada mensaje de los canales de traducción automática.

- El MD es compacto: quién escribió, en qué canal, y la traducción.
  La traducción lleva la etiqueta con el nombre del autor y la bandera
  del idioma de esa traducción (p. ej. `Ana 🇵🇱: Dzień dobry`).
- Solo llega si el mensaje **no está ya en tu idioma**, nunca por tus
  propios mensajes, y nunca por mensajes sin texto (solo archivos).
- **Anti-spam:** los DM salen por una cola pequeña, de uno en uno con
  1 s entre envíos (máximo 50 pendientes), para que un canal muy activo
  no mande decenas a la vez.
- **Si cierras tus MD**, el envío falla y el bot **desactiva tu /dm-auto
  solo** (en silencio) y te avisa la próxima vez que uses `/mi-idioma`.
- Los DM también **cuentan para el guard mensual** (1.900.000
  caracteres) y se pausan con él.
- `/estado` muestra **solo tu** estado de DM (nunca el de otros
  usuarios). `/mi-idioma` también te muestra si lo tienes activado.

### Voz: no hay modo voz en Lingua TKA

La traducción de **voz en vivo es de VoxBot** (voz = VoxBot,
texto = Lingua TKA). Duplicar la voz en este bot no tiene sentido:
VoxBot ya se une a voz, transcribe con Groq Whisper y traduce en vivo.

### Comandos

| Comando | Quién | Qué hace |
| --- | --- | --- |
| `/canal agregar <canal>` | Admin | Agrega un canal a la traducción automática (modo `repost`). |
| `/canal quitar <canal>` | Admin | Quita un canal (también quita su vínculo, si tenía). |
| `/canal listar` | Admin | Canales con su modo, y vínculos (canal → idioma). |
| `/canal modo <canal> <repost\|respuesta>` | Admin | Cambia el modo de un canal. |
| `/canal vincular <canal-A> <idioma-A> <canal-B> <idioma-B>` | Admin | Enlaza dos canales; si uno ya está en un grupo, el otro se suma a ese grupo. |
| `/canal desvincular <canal>` | Admin | Quita el vínculo de un canal. |
| `/idiomas agregar <idioma>` | Admin | Agrega un idioma destino (nombre o código). |
| `/idiomas quitar <idioma>` | Admin | Quita un idioma destino (no el último). |
| `/idiomas listar` | Admin | Idiomas destino y el límite. |
| `/idiomas limite <número>` | Admin | Máximo de idiomas destino permitidos. |
| `/traducir <texto> [idioma]` | Todos | Traduce un texto. El idioma puede ser cualquiera de la lista configurada o cualquier idioma válido de Azure. Si no eliges idioma, usa tu `/mi-idioma`. |
| `/mi-idioma <idioma>` | Todos | Guarda tu idioma preferido (destino por defecto de `/traducir`; en modo `respuesta`, la traducción a ese idioma aparece primero). También muestra si tienes activada la traducción por MD. Escribe `quitar` para borrarlo (también desactiva tu `/dm-auto`). |
| `/dm-auto <on\|off>` | Todos | Traducción automática por MD en tu idioma (opt-in). Requiere tener `/mi-idioma` guardado para activarlo. |
| `/estado` | Todos | Canales y modos, idiomas destino y límite, vínculos, tu estado de DM, y uso de este mes contra la cuota. |

## Rapidez: más rápido que Lingua Link

- **Una sola llamada a Azure por mensaje.** Cada mensaje se traduce con
  una única petición a la API de Azure Translator y se publica en cuanto
  llega la respuesta. No hay intermediarios, no hay colas, no hay esperas
  artificiales, no hay reintentos con pausa larga: si Azure falla, se
  registra el error y se omite ese mensaje.
- **En modo `respuesta` y en canales vinculados**, la respuesta o el
  reflejo sale inmediatamente, sin webhook ni borrado de por medio.
- La velocidad real depende de la respuesta de Azure (normalmente menos
  de un segundo) más el tiempo de Discord.
- La instancia gratuita de Render se duerme por inactividad y la primera
  traducción tardaría ~50 s en despertar. El monitor de UptimeRobot sobre
  `GET /health` (cada 5 minutos) la mantiene despierta para que eso no
  pase. El endpoint de salud también sirve para `GET /`.

## Uso y cuota (guard)

- Azure F0 es gratis hasta **2.000.000 caracteres/mes**. Microsoft cobra
  el texto de origen multiplicado por la cantidad de idiomas destino, y
  el bot cuenta así (conteo conservador) cada carácter enviado a Azure.
- El uso se guarda en `data/usage.json` por mes y se reinicia cada mes.
- Al llegar a **1.600.000 caracteres (80%)**, el bot publica un aviso
  único en el primer canal configurado.
- Al llegar a **1.900.000 caracteres**, la traducción automática (y el
  reflejo y `/traducir`) se pausa hasta el mes siguiente. `/estado`
  muestra el uso y si está activa o pausada.

## Persistencia (importante en Render Free)

La configuración vive en `data/` (`config.json`, `user-languages.json`,
`dm-auto.json`, `usage.json`). **Render Free tiene sistema de archivos
efímero: cada despliegue borra `data/`.** Por eso:

- Al arrancar sin `config.json`, el bot siembra la configuración desde
  las variables de entorno `TRANSLATE_CHANNELS`, `TRANSLATE_LANGUAGES`,
  `LANGUAGE_LIMIT` y `LINK_GROUPS`.
- **Mantén esas variables actualizadas en Render con la lista final**
  (canales, idiomas, límite y grupos vinculados se pierden en cada
  despliegue si no están en la variable).
- Los idiomas preferidos de `/mi-idioma`, los `/dm-auto` activados y el
  conteo de uso del mes se pierden en cada despliegue (el uso se reinicia
  en 0 ese mes).

## Variables de entorno

Ver `.env.example`. Resumen:

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `DISCORD_TOKEN` | Sí | Token del bot de Discord. |
| `AZURE_TRANSLATOR_KEY` | Sí | Clave del recurso Translator de Azure (KEY 1). |
| `AZURE_TRANSLATOR_REGION` | No | Región del recurso (`global` por defecto). |
| `TRANSLATE_CHANNELS` | No | IDs de canales semilla, separados por comas. |
| `TRANSLATE_LANGUAGES` | No | Idiomas destino semilla (`es,en,pl,ja,fr,de,it,zh-Hans,ko,tr,ro,pt,ru,uk,ar,hi,id,vi,th,ms,nl,sv,da,fi,nb`). |
| `LANGUAGE_LIMIT` | No | Límite de idiomas destino (`25`). |
| `LINK_GROUPS` | No | Grupos vinculados semilla: `idCanal:idioma,idCanal:idioma;...` (grupos separados por `;`). |
| `GUILD_ID` | No | Servidor para registrar los slash commands al instante (TKA: `1325826176991887500`). Sin él, los comandos son globales y tardan hasta 1 hora. |
| `MAX_MIRROR_BYTES` | No | Tamaño máximo de adjunto para re-subirlo (`8388608` = 8 MB). |
| `PORT` | No | Puerto del servidor de salud (`3000`, Render lo asigna). |
| `DRY_RUN` | No | `1` = arranca solo el servidor de salud, sin Discord (pruebas). |

## Requisitos en Discord

- En el **Developer Portal**: activar el intent privilegiado
  **Message Content Intent** (Bot > Privileged Gateway Intents), o el bot
  no podrá leer el texto de los mensajes.
- Permisos del bot en el servidor: **Ver canal, Enviar mensajes,
  Gestionar mensajes** (para borrar originales en modo repost),
  **Gestionar webhooks** (para re-publicar como el autor) y
  **Leer el historial de mensajes**.
- Enlace de invitación (reemplaza `CLIENT_ID` por el Application ID):
  `https://discord.com/oauth2/authorize?client_id=CLIENT_ID&permissions=536947712&scope=bot%20applications.commands`

## Desarrollo local

```bash
npm install
cp .env.example .env   # pon tus claves (nunca las subas a GitHub)
npm run check          # node --check de todos los archivos
npm test               # pruebas en seco (sin credenciales ni Discord)
npm start              # arranca el bot
```

`DRY_RUN=1 npm start` arranca solo el servidor de salud
(`GET http://localhost:3000/` → `ok`).

## Despliegue

Ver `SETUP.md` (checklist ordenado: GitHub → Discord → Render →
UptimeRobot → Azure → pruebas en vivo). `render.yaml` define el servicio
web gratuito de Render (`npm install`, `node index.js`).

## Idiomas soportados

Cualquier idioma de Azure Translator. Los 25 por defecto (bandera +
código ISO + nombre en su propio idioma — endónimo):

| Código | Idioma | Código | Idioma |
| --- | --- | --- | --- |
| `es` | 🇪🇸 español | `en` | 🇬🇧 English |
| `pl` | 🇵🇱 polski | `ja` | 🇯🇵 日本語 |
| `fr` | 🇫🇷 français | `de` | 🇩🇪 Deutsch |
| `it` | 🇮🇹 italiano | `zh-Hans` | 🇨🇳 中文 |
| `ko` | 🇰🇷 한국어 | `tr` | 🇹🇷 Türkçe |
| `ro` | 🇷🇴 română | `pt` | 🇵🇹 português |
| `ru` | 🇷🇺 русский | `uk` | 🇺🇦 українська |
| `ar` | 🇸🇦 العربية | `hi` | 🇮🇳 हिन्दी |
| `id` | 🇮🇩 Bahasa Indonesia | `vi` | 🇻🇳 Tiếng Việt |
| `th` | 🇹🇭 ไทย | `ms` | 🇲🇾 Bahasa Melayu |
| `nl` | 🇳🇱 Nederlands | `sv` | 🇸🇪 svenska |
| `da` | 🇩🇰 dansk | `fi` | 🇫🇮 suomi |
| `nb` | 🇳🇴 norsk bokmål | | |

La lista completa está en `src/languages.js` (más de 100 códigos, todos
con su endónimo; solo los 25 por defecto tienen bandera asignada — un
idioma fuera de ellos se muestra con su endónimo y sin bandera, y si
no tiene endónimo conocido, se muestra su código en mayúsculas). En
Discord, el autocompletado de los comandos de idioma sugiere por nombre
o código; también acepta nombres en español o inglés ("japonés",
"Japanese", "chino", "polaco", etc.), pero lo que se muestra es siempre
bandera + endónimo. Las banderas nunca eligen idioma.
