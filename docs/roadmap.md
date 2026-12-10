# Características por implementar

Ideas acordadas para la interfaz nueva, ordenadas por estado. Cada una se diseña vista por vista
antes de construirla.

## En curso: editor de endpoints

| Característica | Estado | Notas |
| --- | --- | --- |
| Reglas como sección propia ("Cuándo se envía") | Hecho | Encima de cuerpo, headers y comportamiento, porque decide qué respuesta se envía. |
| Duplicar una respuesta | Hecho | La copia queda justo después de la original y siempre es condicional. |
| Respuestas desde plantilla | Hecho | 404, 401, 403, 422, 429 y 500, cada una con una regla inicial, cuerpo y headers típicos. |
| Reordenar respuestas arrastrando | Hecho | Asa en las pestañas condicionales e indicador de dónde caerá. Los botones de mover siguen disponibles para teclado. |
| Copiar como cURL o fetch | Hecho | Desde el menú de cada endpoint y desde el editor, también la petición que activa una respuesta. |
| Editor de código real | Hecho | CodeMirror con los colores de la app, errores de JSON en el sitio y autocompletado de variables. |
| Probar en vivo | Hecho | Drawer que evalúa la configuración actual, aunque no esté guardada: qué respuesta gana y por qué, latencia, fallos, estado, headers y cuerpo. |
| Estadísticas de uso como línea de tendencia | Hecho | En las tarjetas del listado y en el detalle, con el reparto por respuesta. Datos de ejemplo en modo mock; el servidor todavía no guarda el uso. |

## Para más adelante

### Historial de cambios del endpoint

Ver qué cambió, quién lo cambió y cuándo, y volver a una versión anterior. Hay que tomarlo con
pinzas: implica guardar versiones en el servidor, decidir cuánto tiempo se conservan y cómo se
muestran las diferencias. Antes de construirlo hace falta una propuesta propia.

### Agrupar y reordenar endpoints

Agrupar endpoints en carpetas o secciones definidas por el usuario (hoy se agrupan solo por
recurso) y cambiar su orden en el listado.

### Plantillas de proyecto

Crear un proyecto a partir de una plantilla con endpoints y respuestas listos, como el proyecto de
ejemplo de la Pokédex.

### Duplicar un proyecto

Copiar un proyecto completo, con sus endpoints y respuestas, para partir de él.

### Copiar como cURL en modo mock

En modo mock la API falsa vive en el navegador, así que un cURL copiado no responde desde la
terminal. Avisarlo en el menú y en el toast, y ofrecer "Probar aquí" con esa misma petición.

### Ajustes del proyecto que cada recurso puede cambiar

El proyecto define los valores por defecto y cada parte puede sobrescribirlos. Los endpoints ya
pueden heredar la autenticación, no pedir ninguna o usar una propia. Al diseñar Recursos, cada
recurso tendrá la paginación, los nombres de campos y el envoltorio en "Del proyecto" por defecto,
con la opción de cambiarlos.

### Notificaciones más cuidadas

Rediseñar las notificaciones (toasts) para que sean mucho más bonitas y coherentes con el resto del
sistema visual.

### Repositorio de casos de uso

Una sección de la landing con historias de situaciones reales (una flota de repartidores,
cargadores eléctricos, monitores de pacientes...) que explican paso a paso cómo se resuelven con
MockupAPI: de qué trata, por qué la fuente, los estados, los campos y los tipos de evento son los
que son. Cada historia termina con la opción de clonar el proyecto en tu propia instalación.

- Empezar con historias propias, escritas "para dummies", y abrirlo después a la comunidad para
  que agregue las suyas.
- Sirve como onboarding: quien llega nuevo entiende el producto viendo casos concretos y arranca
  con un proyecto funcionando en vez de uno vacío.
- Necesita definir un formato exportable de proyecto (recursos, endpoints, streams) que la
  instalación pueda importar; se apoya en "Plantillas de proyecto" y "Duplicar un proyecto".
- Primeras historias: los streams de ejemplo de Repartidores, Cargadores eléctricos y Monitores
  de pacientes.

### Streams por MQTT (segunda etapa)

Un canal más para los streams, pensado para IoT (Node-RED, Home Assistant, AWS IoT, paneles
industriales). No se hace ni en frontend hasta la segunda etapa.

- Modelo distinto a SSE y WebSocket: el cliente no se conecta al stream, se conecta una vez al
  broker del proyecto y se suscribe a tópicos de uno o varios streams. La UI debe dejarlo claro:
  opción "MQTT, publica en el broker del proyecto" al elegir canal, una tarjeta "Broker MQTT del
  proyecto" en la lista de Streams (dirección `mqtt://` y `wss://.../mqtt`, autenticación,
  clientes) y, en Conexión, los tópicos del stream en vez de su URL.
- Tópicos derivados de lo que ya existe: `m/<slug>/<stream>/<fuente>/<tipo>`, y el estado de cada
  fuente publicado retenido en `.../<fuente>/status`. El estado "No envía nada" se apoya en el Last
  Will del protocolo.
- Servidor: no incrustar un broker de terceros sino un broker simulado propio sobre
  `netty-codec-mqtt`. MockupAPI es el único que publica, así que basta con CONNECT con la API key,
  suscripciones con comodines, QoS 0 y 1, retenidos, Last Will y keepalive. Al ser propio puede
  portarse mal a propósito (caos: rechazar con códigos, cortar, no confirmar, duplicar).
- Puerto 1883 (8883 con TLS) opcional; MQTT sobre WebSocket por el puerto HTTPS siempre.
- Fuera de la primera versión: que los clientes publiquen comandos hacia la fuente.

### Consola: siguientes pasos

La consola ya envía peticiones reales al mock (en modo mock las responde el navegador), con
historial local por proyecto y apertura desde el drawer de "Probar". Pendiente: guardar peticiones
con nombre, variables de entorno y rellenar las credenciales reales del proyecto.

## Necesita trabajo en el servidor

- **Estadísticas de uso.** El servidor ya emite un evento por cada petición atendida, pero nada lo
  guarda. Hace falta un listener y una tabla de agregados por endpoint y por hora.
- **Plantillas en el cuerpo.** El servidor guarda la marca de "plantilla", pero todavía no sustituye
  las variables (`{{request.path.id}}`, `{{faker.person.fullName}}`, etc.).
