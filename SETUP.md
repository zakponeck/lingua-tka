# SETUP.md — Checklist de despliegue de Lingua TKA

Pasos ordenados para poner el bot en vivo. Ejecutar con tareas de
navegador (GitHub, Discord, Render, UptimeRobot, Azure). **Nunca pegues
tokens ni claves en el chat**: las claves van como variables de entorno
en Render, y el token de Discord solo en Render (y en el `.env` local).

Cuentas (decidido por Brandon, 2026-12-02):
- **GitHub:** la misma cuenta de siempre, `zakponeck`. Repo nuevo
  **`lingua-tka`** (público, como `voxbot` y `bot`).
- **Render:** cuenta **NUEVA** con `zakponeckluckvoltavolta@gmail.com`
  (no usar la de TKA bot ni la de VoxBot).
- **UptimeRobot:** cuenta **NUEVA** con `zakponeckluckvoltavolta@gmail.com`.
- **Azure:** se crea con la cuenta de Microsoft que Brandon elija; la
  tarjeta BBVA es solo para verificación (ver paso 5).

## 1. GitHub — crear el repo `lingua-tka`

1. Entrar a github.com con la cuenta `zakponeck`.
2. Crear repositorio nuevo: nombre `lingua-tka`, público, sin README
   inicial (el repo ya trae README.md).
3. Subir todos los archivos de `~/workspace/lingua-tka/`:
   `index.js`, `package.json`, `render.yaml`, `.env.example`,
   `.gitignore`, `README.md`, `SETUP.md`, `src/` (6 archivos),
   `test/dry-run.mjs`. **NO subir** `.env` (no existe en local) ni
   `node_modules/` ni `data/`.
4. Verificar que el repo quedó en
   `https://github.com/zakponeck/lingua-tka` con los archivos visibles.

## 2. Discord — crear la aplicación y el bot

1. Entrar a https://discord.com/developers/applications con la cuenta
   de Brandon (zakponeck).
2. **New Application** → nombre: **Lingua TKA**.
3. En **Bot**: **Reset Token** y copiar el token (solo se muestra una
   vez; guardarlo para el paso 4, nunca en el chat).
4. En **Bot > Privileged Gateway Intents**: activar **Message Content
   Intent** (obligatorio para leer el texto de los mensajes) y guardar.
   (Server Members Intent no hace falta.)
5. Copiar el **Application ID** (pestaña General Information).
6. Invitar el bot a TKA con este enlace (reemplaza `CLIENT_ID` por el
   Application ID):
   `https://discord.com/oauth2/authorize?client_id=CLIENT_ID&permissions=536947712&scope=bot%20applications.commands`
   Permisos incluidos: Ver canal, Enviar mensajes, Gestionar mensajes,
   Leer el historial de mensajes, Gestionar webhooks.
7. En Discord, verificar que **Lingua TKA** aparece en la lista de
   miembros de TKA.

## 3. Azure — recurso Translator F0 (necesita a Brandon)

> La creación de la cuenta de Azure pide una tarjeta para verificar la
> identidad. **Microsoft NO permite quitar la tarjeta mientras la
> suscripción esté activa** (solo reemplazarla o cancelar la suscripción,
> lo que apaga el traductor). El plan F0 es gratis con límite de gasto
> de $0: la tarjeta no se cobra nada; a lo mucho aparece un cargo
> temporal de ~$1 que se libera solo. La tarjeta BBVA de Brandon sirve
> (aceptan débito; no aceptan virtuales ni prepagadas).

1. Entrar a https://portal.azure.com con la cuenta de Microsoft de
   Brandon (él pone la tarjeta cuando se le pida).
2. Crear recurso: buscar **Translator** → **Create**.
   - Subscription: la suya. Resource group: crear uno nuevo
     (p. ej. `lingua-tka`).
   - **Region: Global**. Name: un nombre único (p. ej. `lingua-tka`).
   - **Pricing tier: Free F0** (2.000.000 caracteres/mes gratis).
   - Review + create → Create.
3. Al terminar, **Go to resource** → **Resource Management > Keys and
   Endpoint**: copiar **KEY 1** y la **región** (`Global`).
   Guardar la clave para el paso 4, nunca en el chat.

## 4. Render — servicio nuevo (cuenta NUEVA)

1. Entrar a https://dashboard.render.com con la cuenta **NUEVA**
   (`zakponeckluckvoltavolta@gmail.com`, iniciar sesión con Google).
2. **New + → Web Service** → conectar el repo
   `zakponeck/lingua-tka` (rama `main`).
   - Name: `lingua-tka`. Region: Oregon. Branch: main.
   - Runtime: Node. Build Command: `npm install`.
     Start Command: `node index.js`. Plan: **Free**.
   - O usar el `render.yaml` del repo (Blueprint): New + → Blueprint,
     elegir el repo; Render crea el servicio con esos valores.
3. En **Environment**, poner las variables (los valores secretos no se
   muestran en el chat):
   - `DISCORD_TOKEN` = token del paso 2.
   - `AZURE_TRANSLATOR_KEY` = KEY 1 del paso 3.
   - `AZURE_TRANSLATOR_REGION` = `global`.
   - `TRANSLATE_CHANNELS` = IDs de los canales iniciales, separados por
     comas (p. ej. el ID de `#chat-test`: `1539605666942165033`).
     **Mantener actualizada: en Render Free cada despliegue borra la
     configuración en disco y el bot vuelve a estos valores.**
   - `TRANSLATE_LANGUAGES` = `es,en,pl,ja,fr,de,it,zh-Hans,ko,tr,ro,pt,ru,uk,ar,hi,id,vi,th,ms,nl,sv,da,fi,nb` (25 idiomas).
   - `LANGUAGE_LIMIT` = `25`.
   - `GUILD_ID` = `1325826176991887500` (TKA, para que los slash
     commands aparezcan al instante).
   - `MAX_MIRROR_BYTES` = `8388608` (opcional).
4. **Deploy** y verificar: estado **Live**, sin errores en los logs
   (`Lingua TKA lista como Lingua TKA#...`).
5. Copiar la URL del servicio (p. ej.
   `https://lingua-tka.onrender.com`).

## 5. UptimeRobot — monitor nuevo (cuenta NUEVA)

1. Entrar a https://uptimerobot.com con la cuenta **NUEVA**
   (`zakponeckluckvoltavolta@gmail.com`, Login with Google).
2. **Add New Monitor**: tipo **HTTP(s)**, nombre `lingua-tka`,
   URL = la URL de Render del paso 4 (raíz, `/` responde `ok`),
   intervalo **5 minutos**.
3. Verificar que el monitor queda **Up**.

## 6. Pruebas en vivo en TKA

1. En `#🤖・bot-commands` o `#chat-test`, probar:
   - `/estado` → debe mostrar canales, los 25 idiomas por defecto,
     límite 25, uso 0.
   - `/traducir texto: Dzień dobry idioma: español` → responde
     "Buenos días" (o similar).
   - `/mi-idioma polaco` → confirma el idioma preferido (muestra
     `🇵🇱 polski (pl)`) y el estado de la traducción por MD (desactivada).
   - `/traducir texto: Good morning` (sin idioma) → usa el preferido
     (polski); la respuesta viene etiquetada con tu nombre y la bandera
     (p. ej. `zakponeck 🇵🇱: Dzień dobry`).
2. **Modo repost** (por defecto en los canales agregados): escribir en
   `#chat-test` un mensaje en inglés (p. ej. `Hello everyone`) y
   verificar que el bot lo borra y lo re-publica con su nombre y avatar,
   con el original y las traducciones etiquetadas con el nombre del
   autor y la bandera del idioma de cada traducción
   (p. ej. `Anufa 🇬🇧: Hello everyone`, `Anufa 🇵🇱: Dzień dobry`).
3. **Modo respuesta**: `/canal modo canal: #chat-test modo: respuesta`,
   escribir otro mensaje y verificar que el bot responde sin borrar.
   Volver a dejar el modo que Brandon prefiera.
4. **Idiomas**: `/idiomas listar` muestra los 25 idiomas por defecto.
   `/idiomas agregar cantonés` → el bot avisa que se llegó al límite
   (25/25). `/idiomas limite 26` y luego `/idiomas agregar cantonés`
   → aparece en `/estado` como `粵語 (yue)`. Probar un mensaje en
   cantonés si se quiere, y dejar la lista como Brandon prefiera.
5. **DM por persona (`/dm-auto`)**: con `/mi-idioma polaco` ya guardado,
   `/dm-auto on` → confirma la activación. Escribir en `#chat-test` un
   mensaje en español (p. ej. `Hola a todos`) y verificar que llega por
   MD la traducción al polaco (compacta: etiqueta `Autor 🇵🇱: ...`,
   traducción y canal). Escribir un mensaje en polaco → **no** debe
   llegar MD (ya está en su idioma). `/dm-auto off` al terminar la
   prueba (o dejarlo activado, según Brandon). `/mi-idioma` muestra si
   el DM está activado.
6. **Vínculos** (si Brandon quiere probarlos): crear dos canales de
   prueba o usar canales existentes, `/canal vincular` con sus idiomas,
   escribir texto + subir una imagen en uno y verificar que en el otro
   aparece la traducción **con la imagen** y SIN bandera ni etiqueta
   (solo el texto traducido, como la persona, en el idioma de ese
   canal). `/canal desvincular` al terminar la prueba si no se quedan.
7. **Uso**: `/estado` debe mostrar los caracteres usados este mes.

## 7. Después de verificar: MohCitrus y Lingua Link

- **MohCitrus**: si Lingua TKA ya traduce en `#chat-test`, apaga el
  auto-translate de MohCitrus en ese canal (o quítalo del canal) para
  no tener dos bots traduciendo lo mismo. **Preguntar a Brandon antes.**
- **Lingua Link**: ya está configurada en el servidor y tiene sus
  errores conocidos (bandera de japonés → árabe; no refleja medios).
  Lingua TKA no toca su configuración. Si Brandon quiere, se puede
  comparar velocidad y resultado lado a lado y luego decidir si se
  quita Lingua Link.

## Notas operativas

- **Cada despliegue en Render borra `data/`**: canales, modos,
  vínculos, idiomas, límite, idiomas de usuarios, `/dm-auto` activados
  y uso del mes se pierden. Después de un despliegue, revisar `/estado`
  y, si hace falta, volver a configurar con los comandos (o actualizar
  `TRANSLATE_CHANNELS` / `TRANSLATE_LANGUAGES` / `LANGUAGE_LIMIT` en
  Render antes de desplegar).
- **Logs**: `Lingua TKA lista como ...` al arrancar; los errores de
  Azure salen como `Error al traducir: Azure Translator <código>...`.
  Un 401 es clave inválida; un 403 con F0 es cuota mensual agotada.
- **Límites de Discord**: los mensajes re-publicados se recortan a
  2000 caracteres; los adjuntos de más de 8 MB (o `MAX_MIRROR_BYTES`)
  se publican como enlace.
- **Rapidez**: una sola llamada a Azure por mensaje, sin colas ni
  esperas. Si una traducción tarda, casi seguro es la instancia de
  Render dormida (revisar UptimeRobot) o Azure lento, no el bot.
