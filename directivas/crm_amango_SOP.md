# Directiva: CRM multicanal Amango

## Objetivo
Construir un CRM multicanal para Amango (amangocol.com), una marca de bebidas y snacks a base de mango con 2 sedes en Barranquilla. Centraliza en una sola bandeja las conversaciones de WhatsApp (una línea por sede) e Instagram, les hace seguimiento a los pedidos con un pipeline y tiene un dashboard para los dueños. SIN agente de IA: siempre responde una persona.

## Decisiones del negocio (confirmadas por el usuario el 28-12-2026)
- Cuentas: 1 de los dueños (rol admin, ve todo) y 1 por sede, Calle 76 y Calle 82 (rol location_staff, solo ve su sede). El esquema admite más cuentas por sede.
- No hay agente de IA. No construir nada de IA.
- Pagos: Nequi, Daviplata, Bancolombia, efectivo y link de pago. Solo se registra el método, sin integrar pasarelas.
- El domicilio cuesta según la zona: tabla de zonas con tarifa por sede.
- Pipeline por pedido: Nuevo, Armando pedido, Esperando pago, En preparación, En camino / Listo para recoger, Entregado, Cancelado. Las etapas se mueven a mano.
- Diseño: el mismo estilo de amangocol.com, solo modo claro. Fondo crema FFFBF0, verde 046C32 y 377F4A, amarillo FCCE06, fondos suaves EEF7E4 y FEF8DC, texto 1A2E1F. Fuentes: Plus Jakarta Sans (títulos), Inter (interfaz) y Fredoka (marca). Tarjetas con radio de 18 px, píldoras y sombras teñidas de verde. Más compacto que la web.
- Logo en assets/logo-amango.png (verde 046E32, amarillo FCCE03).
- Canales: SOLO WhatsApp, un número por sede. NO hay Instagram ni Messenger.
- Los dueños deben poder filtrar por sede en la bandeja, los pedidos y el dashboard.
- No hay respuestas automáticas de ningún tipo (tampoco fuera de horario).
- No se importan clientes: se empieza desde cero.
- Contactos: únicos por (location_id, phone). Cada sede maneja sus propios contactos.

## Estado actual
- Plan aprobado el 28-12-2026.
- **Fases 0 a 7: IMPLEMENTADAS** (28-12-2026).
  - Fase 2: Migración `20261228223634_fase2_crm_schema.sql` aplicada en Supabase Cloud. 16 tablas en `public`, todas con RLS activo (`rowsecurity = true`), triggers automáticos (códigos A-0001, subtotal/total, historial de etapas, unread_count y tiempo de primera respuesta) y seed de canales, etapas, zonas de domicilio y menú Amango. Datos demo en `scripts/seed-demo.mjs` y verificación RLS en `scripts/verify-fase2.mjs`.
  - Fase 3: Bandeja de WhatsApp (`/`) con chat en tiempo real por recarga, búsqueda, filtros de estado, ficha editable de cliente, notas internas y creación rápida de pedidos; directorio `/contactos`.
  - Fase 4: Pipeline de pedidos (`/pedidos`) con kanban en escritorio, píldoras/lista en celular, cambio de etapa en 1 clic, cálculo automático de domicilio por zona y CRUD completo de menú y zonas en `/ajustes` (solo dueños).
  - Fase 5: Webhook de Zernio (`/api/webhooks/zernio`) con firma HMAC-SHA256, deduplicación por `X-Zernio-Event-Id` en `webhook_events`, envío real por `@zernio/node` v2 en `src/lib/zernio.ts` y detector de canales (`/api/zernio/channels`).
  - Fase 6: Dashboard (`/inicio`) con filtros de rango (hoy/7d/30d/todo), ventas entregadas, ticket promedio, tasa entregados vs. cancelados, primera respuesta, comparativo por sede (solo dueños), distribución por etapa y medio de pago, y chats sin responder.
  - Fase 7: PWA (`src/app/manifest.ts`, `public/sw.js`, iconos 192/512/apple-touch), Web Push (`web-push` + VAPID en `.env.local`, `/api/push/subscribe`, `PushToggle`), auditoría de seguridad (0 secretos en código/cliente).
- Proyecto Supabase: ref kfhyklkpavamvnofakpt. Claves en `.env.local` (ignorado por git).
- Fuente del plan: el brief "Brief-CRM-Claude-Code (1).md", que está en la raíz del proyecto.

## Entradas
- Credenciales de Supabase: URL, anon key, service role key y project ref. Van en `.env.local` y nunca se suben al repo.
- Credenciales de Zernio: API key y webhook secret.
- Datos del negocio: sedes, menú y precios, horarios, etapas del pipeline.

## Salidas
- App Next.js (App Router + TypeScript) en un repo de GitHub, desplegada en Vercel como PWA instalable.
- Migraciones versionadas en `supabase/migrations/`.
- Scripts auxiliares en `scripts/` para tareas puntuales (crear las cuentas, cargar el menú). Se escriben en Node (.mjs) porque Python NO está instalado en esta máquina (python.exe y py.exe son solo los accesos directos de la Microsoft Store). La lógica de la app vive en Next.js.

## Stack (no negociable, según el brief)
- Next.js + TypeScript, Supabase Cloud (DB + Auth), Zernio como única vía de mensajería, GitHub y Vercel.
- WhatsApp, Instagram y Messenger se conectan solo por la API de Zernio. No usar la API de Meta directa, ni librerías no oficiales, ni sesiones propias.
- Conexión a Supabase y Zernio por API directa, no por MCP.

## Pasos (orden de fases)
0. Preparación: instalar la Supabase CLI, crear el repo y enlazar el proyecto.
1. Base, login y roles (admin, manager, agent).
2. Migraciones completas: tablas, RLS, triggers y seed. Mostrar el esquema y esperar la aprobación antes de aplicarlo.
3. Bandeja de conversaciones y ficha de contacto.
4. Catálogo, zonas de domicilio, pipeline de pedidos y asignación por sede.
5. Canales con Zernio: webhooks validados y envío de mensajes.
6. Dashboard y reportes.
7. PWA, notificaciones push y deploy en Vercel.

Cada fase termina con algo que el usuario pueda probar. Al cerrarla, explicar en una línea qué se hizo.

## Reglas
- Toda la interfaz en español (Colombia), montos en COP guardados como enteros, zona horaria America/Bogota.
- Móvil primero.
- RLS activo en todas las tablas. La service role key se usa solo en el servidor.
- Tablas y columnas en inglés y en snake_case.
- Todo cambio de esquema es una migración nueva creada con la CLI. Nunca editar una migración ya aplicada ni crear nada a mano desde el panel de Supabase.
- No inventar funcionalidades fuera del brief. Las ideas extra se proponen como sugerencias aparte.

## Restricciones y casos borde conocidos
- WhatsApp: pasadas 24 h desde el último mensaje del cliente, solo se puede escribir con plantillas aprobadas.
- Webhooks de Zernio: hay que responder 2xx en menos de 5 s. Guardar el evento primero (tabla `webhook_events`, con deduplicación por `X-Zernio-Event-Id`) y procesarlo después. Validar la firma HMAC con `X-Zernio-Signature` antes de procesar.
- Zernio API v2: usar el SDK oficial `@zernio/node` (`>= 0.4.3`) mediante `zernio.v2` (`profiles`, `connections`, `accounts`, `posts`, `whatsapp`, `phoneNumbers`, `conversations`, `webhooks`). Cliente solo de servidor en `src/lib/zernio.ts` leyendo `ZERNIO_API_KEY` desde `.env` / `.env.local` (ambos en `.gitignore`). Para escrituras con `POST /v2/profiles`, `POST /v2/posts` y `POST /v2/messages`, usar `Idempotency-Key` (el SDK lo gestiona).
- Conexión directa de WhatsApp en el CRM (`/ajustes?tab=whatsapp`): usa `POST /v2/connections` (`platform: "whatsapp"`, `onboarding: "business_app"` para Coexistencia con QR manteniendo WhatsApp Business en el celular, o `"api"` para número dedicado) + callback `/api/zernio/whatsapp/callback` + selector `/api/zernio/whatsapp/complete` si Meta devuelve varios números.
- Webhooks Zernio v2 (`POST /v2/webhooks`): envían headers Standard Webhooks (`webhook-id`, `webhook-timestamp`, `webhook-signature` en formato `v1,<base64>` firmado con secreto `whsec_<base64>`) y payload con `type` + `data.object`. El endpoint `/api/webhooks/zernio` soporta tanto v2 como v1.
- Control de ventas por chat (`20261229012302_fase3_sales_tracking.sql`): cada chat tiene botones `Venta / No venta` (`markConversationSoldAction`, `markConversationNotSoldAction`, `undoConversationSaleAction`), contador `+1` junto al nombre del cliente (`contacts.orders_count`) y ventana de **5 minutos** validada en servidor y cliente para deshacer una venta marcada por error. El parser determinista `src/lib/order-parser.ts` (probado en `scripts/test-order-parser.mjs`) extrae productos, cantidades, subtotal, domicilio por barrio, total, dirección y pago de los mensajes de pedido de `amangocol.com`. Al buscar `TOTAL:` en el resumen usar límite de palabra `\bTOTAL\s*:` para no coincidir con `Subtotal:`.
- Sincronización Web (`amangocol.com`) + CRM + Meta Conversions API (`20261229031352_fase4_meta_capi_sync.sql`):
  - Comparten el mismo Meta Pixel ID (`2801576410210224`) y el proxy CAPI en Cloudflare (`https://amango-meta.amango.workers.dev/`, o Graph API directa si se configura `META_CAPI_TOKEN`).
  - La web (`Amango (1)/script.js` e `index.html`, ignorada por git del CRM) ya NO dispara `Purchase` al abrir WhatsApp: dispara `Contact` y envía la atribución (`_fbp`, `_fbc` / `fbclid`, `orderId`, productos, teléfono) a `POST https://amango-crm.vercel.app/api/web-orders` con header `X-AMANGO-Order`.
  - El CRM guarda la atribución en `web_order_attributions` y solo envía `Purchase` a Meta CAPI (`src/lib/meta-capi.ts`, `/api/meta/sync`) cuando el equipo marca **✓ Venta** y pasan los **5 minutos** de margen (claim atómico `pending -> sending -> sent` para evitar duplicados y compras falsas). Teléfono hasheado en formato E.164 Colombia sin `+` (`573XXXXXXXXX`).
- Vercel AI Gateway + AI SDK (`ai@^7.1.21`): configurado en `src/lib/ai.ts` (solo servidor) usando `AI_GATEWAY_API_KEY` desde `.env.local`/`.env`. Verificado contra `https://ai-gateway.vercel.sh/v1/models` (HTTP 200). Nota: `npx vercel@latest ai-gateway setup` es para configurar agentes locales en el equipo del usuario, no para el código del proyecto.
- Una misma persona puede escribir por WhatsApp y por Instagram. Se unifica con `contact_identities`.
- Los pedidos de Rappi y DiDi no entran al CRM.
- Push en iOS: solo con la PWA instalada (iOS 16.4 o superior).
- Vercel Hobby no permite uso comercial. Para producción se necesita el plan Pro.
- Entorno local (28-12-2026): Node 24, npm 11 y git disponibles. La Supabase CLI NO está instalada. `python` devuelve un error de acceso (revisar el alias de Microsoft Store o instalar Python).
- En order_items se guarda una copia de product_name y unit_price, para que si cambia el menú no se alteren los pedidos anteriores.
- La terminal del sandbox no tiene red: Invoke-WebRequest a amangocol.com falló con un error SSL/TLS. Para investigar, usar búsqueda web. Los comandos con red (npm install, supabase link, supabase db push, scripts contra Supabase, next build con Google Fonts) necesitan correr fuera del sandbox.
- Supabase Auth (GoTrue) al crear usuarios por Admin API inserta primero en `auth.users` con `raw_app_meta_data` vacío y luego actualiza `app_metadata`. No poner restricciones `CHECK` en `public.profiles` que bloqueen `location_id is null` en perfiles inactivos; usar `not is_active or role = 'admin' or location_id is not null` y sincronizar en `after update of raw_app_meta_data`.
- `npx supabase migration new <nombre>` en Windows PowerShell espera stdin abierto y puede quedar colgado si no se cierra stdin. Usar `"" | npx supabase migration new <nombre>`.
- `supabase db push` en la CLI v3.8.0 apunta por defecto al stack local (`127.0.0.1:54322`); para aplicar en Supabase Cloud pasar siempre `--remote --yes`.
- Next.js 16 usa `src/proxy.ts` (función `proxy`) en lugar de `middleware.ts`. Además, `cacheComponents: true` del scaffold inicial falla si páginas autenticadas leen `cookies()` fuera de `<Suspense>`, así que se dejó desactivado en `next.config.ts`.
- `web-push` con Turbopack (Next.js 16) no expone `export default`; usar siempre imports nombrados (`import { setVapidDetails, sendNotification } from "web-push"`).
- ESLint de React 19 (`react-hooks/set-state-in-effect`) prohíbe `setState` síncrono dentro de `useEffect`: sincronizar formularios en manejadores de eventos o dentro de funciones `async` en el efecto.
- Bandeja de chats (`src/components/inbox-view.tsx`): NO usar `Element.scrollIntoView()` dentro de tarjetas con `overflow-hidden`, porque desplaza el contenedor padre y recorta la parte superior de la lista y la cabecera del chat. Desplazar únicamente el contenedor interno (`el.scrollTop = el.scrollHeight`) y mantener `min-h-0` en ambas columnas del grid.
- Filtro de conversaciones: solo `Abiertas` y `Cerradas`. Al pulsar **✓ Sí** (venta realizada, en 1 clic sin modales), el chat queda `Abierta` durante 5 minutos (margen para deshacer) y luego pasa automáticamente a `Cerrada` junto con el envío a Meta CAPI (`closeMaturedSoldConversations` + `flushPendingMetaPurchases`). Al pulsar **✕ No**, pasa a `Cerrada` con opción `Cambiar`.
- Respuestas rápidas (`20261229033654_fase5_quick_replies.sql`, tabla `quick_replies` con RLS): visibles para dueños y sedes en la Bandeja como barra de botones sobre el campo de texto y con autocompletado al escribir la palabra corta (con o sin `/`: `promos`, `datos`, `domicilio`, `chamoy`, `revendedor`, `sede82`, `sede76`, `envio`, `horario`, `mangolada`). Editables por dueños en `/ajustes?tab=respuestas`.
- Vercel CLI: enlazado al proyecto `amango2/amango-crm` (conectado al repo `amangocrm-collab/amango`). Para cargar variables por CLI sin exponer secretos en la línea de comando, usar `vercel env add <KEY> -e production,preview --force --yes --sensitive` pasando el valor por stdin.
