# Anotador

Aplicación de Windows para apuntes de clase, con cuadernos por materia, fechas semanales, clases numeradas y tema oscuro.

Descargá `Anotador-Setup-<versión>.exe` desde la sección **Releases** del repositorio y abrilo en tu notebook con Windows. Se instala en tu usuario, sin permisos de administrador, y crea un acceso directo.

## Versiones y actualización automática

Anotador busca nuevas versiones en las Releases de GitHub al abrirse y cada 4 horas. Si encuentra una, la descarga en segundo plano y muestra **⟳ Reiniciar para actualizar** en el panel lateral. Al pulsarlo guarda los apuntes y reinicia con la versión nueva; si no lo pulsás, se instala sola al cerrar la app. La versión instalada se ve al pie del panel lateral, junto a **Buscar actualizaciones**.

Los apuntes no se tocan al actualizar ni al desinstalar: siguen en la carpeta de datos de Windows (`%APPDATA%\Anotador`), la misma que usaba el ejecutable portátil anterior. Quien tenga el `.exe` portátil viejo debe instalar `Anotador-Setup` una vez; desde ahí las actualizaciones llegan solas. El portátil no puede reemplazarse a sí mismo.

Numeración: `package.json` define la versión mayor y menor (por ejemplo `1.1`). Cada publicación de GitHub Actions completa el último número con el número de ejecución (`1.1.12`, `1.1.13`…) y crea la release `v1.1.12` con el instalador, `latest.yml` y el `.blockmap` que usa el actualizador. Para un cambio grande, subí la versión menor o mayor en `package.json`. Prueba del módulo: `node scripts/test-updater.cjs` (también corre con `npm test`).

El botón **Clase de hoy** abre o crea la clase correspondiente al día de cursada. Incluye listas, capturas movibles y redimensionables, y adjuntos PDF y PowerPoint que se abren con la aplicación asociada en Windows.

Para obtener explicaciones de texto e imágenes, ingresá tu clave de OpenAI en **Ajustes de IA**. Requiere conexión a Internet y créditos de API. La clave se guarda cifrada en Windows. Los apuntes se guardan localmente en cada equipo.

La autocorrección actual cubre un listado de errores frecuentes en español. Las correcciones muestran el texto original al pasar el mouse.

## Desarrollo

Requiere Node.js 24 y Windows para generar el ejecutable.

```sh
npm ci
npm start
npm run build    # instalador en dist/, sin publicar
```

El flujo de GitHub Actions genera una descarga para Windows cuando se actualiza la aplicación en la rama principal. Antes de publicar corre todas las pruebas, primero sobre el código y después sobre el ejecutable compilado; si alguna falla, no se publica. En cada pull request corren las mismas pruebas sin publicar nada.

### Pruebas

```sh
npm test                 # las pruebas de scripts/ sobre el código fuente
npm run build
npm run test:packaged    # las mismas pruebas sobre dist/win-unpacked/Anotador.exe, más la verificación del app.asar
```

Cada prueba usa un perfil temporal aislado, simula la IA y Notion, y no envía datos reales. Para agregar una prueba, creá `scripts/test-<nombre>.cjs`: `npm test` la toma automáticamente. Si abre la app con Electron, aceptá como primer argumento la ruta de un ejecutable empaquetado, como hacen las demás.

## Copia en Mi nube (Nextcloud)

En **☁ Mi nube** del panel lateral se activa una copia de cada clase en la carpeta que sincroniza el cliente de escritorio de Nextcloud. Anotador la encuentra en la configuración de Nextcloud (`%APPDATA%\Nextcloud\nextcloud.cfg`); si no está, se elige a mano. Viene apagada.

Cada clase es una carpeta `Facultad\<Materia>\<fecha> - Clase N - Título\` con todo junto:

- `clase.md`: el apunte en texto, con un encabezado con materia, número, fecha, capturas y adjuntos. Es lo que lee el asistente de la facultad.
- `Captura 1.png`, `Captura 2.jpg`…: las capturas pegadas en la hoja, numeradas de arriba hacia abajo y enlazadas desde `clase.md`.
- Los PDF y PowerPoint adjuntos a la clase, con su nombre original.
- `clase.pdf` (opcional, apagado por defecto): el mismo PDF que genera **Descargar → PDF**. Se activa con **Guardar también un PDF de cada clase**.

Las clases copiadas con el formato anterior (`.md` y `.pdf` sueltos y la carpeta `Adjuntos`) se pasan solas a este formato la primera vez que corre la copia.

Se copia 15 segundos después de dejar de escribir (como máximo cada minuto) y solo se reescribe lo que cambió. Sin Internet funciona igual: Nextcloud sube los archivos al volver la conexión. Si cambia el título, el número, la fecha o la materia, se reemplazan los archivos que escribió Anotador para esa clase. Borrar una clase o un cuaderno en Anotador **no** borra su copia. El estado se guarda en `nube-export.json`, junto a los datos locales.

Pruebas: `node scripts/test-nube.cjs` (sin Electron) y `node scripts/test-nube-ui.cjs` (la app con un perfil y una carpeta de Nextcloud temporales).

## Edición y atajos

- Las capturas se pueden mover y redimensionar libremente; el texto queda por encima.
- `Ctrl + E` explica el texto o la captura seleccionada (requiere configurar la IA).
- `Backspace` o `Supr` borra la captura seleccionada.
- Las explicaciones mantienen el fondo verde. `Enter` dentro de una explicación continúa en un párrafo normal; `Shift + Enter` permite un salto dentro del bloque.

Pruebas de interacción con datos aislados: `node scripts/test-editor.cjs` y `node scripts/test-delete.cjs`. Las pruebas del editor simulan las respuestas de IA, sin llamadas ni consumo de API.

## Espacio de trabajo y descargas

El botón ☰ de la barra superior oculta o muestra el panel izquierdo; la preferencia se conserva al abrir la aplicación. La hoja aprovecha el ancho disponible y la barra flotante permanece accesible al desplazarse.

En una clase, **Descargar → PDF**, junto a **Borrar clase**, guarda sus apuntes. En un cuaderno, **Descargar → PDF** reúne todas las clases, ordenadas por fecha, con cada clase en una página nueva. Se elige el nombre y la ubicación desde el diálogo de Windows. Los PDF usan fondo blanco, incluyen capturas y explicaciones, y adaptan el contenido a A4 sin superponer imágenes y texto. Los PDF y PowerPoint adjuntos se enumeran por nombre; sus páginas no se incorporan.

Prueba de interfaz y exportación con datos aislados: `node scripts/test-layout-pdf.cjs`. Verificación de ubicación de explicaciones: `node scripts/test-placement.cjs`.

## Sincronización con Notion

Abrí **Conectar Notion** o el botón **Sincronizar ahora** de la barra superior. Esta conexión pertenece a Anotador y funciona sin tener abierto Codex; el complemento de Notion del chat no proporciona credenciales a la aplicación.

1. Creá un [token personal de Notion](https://www.notion.so/developers/tokens), con la capacidad **Notion API**, y pegalo en el campo de la app. No lo pegues en un chat ni en archivos del repositorio. También se admite un token de conexión interna con permisos de lectura, inserción y actualización; en ese caso, compartí la página de destino con esa conexión.
2. Pegá el enlace de la página de destino y guardá la conexión. La clave se cifra con el almacenamiento seguro de Windows y nunca se devuelve a la interfaz.
3. Dejá activada la sincronización automática o usá **Sincronizar ahora** cuando quieras.

Se crea una página por cuaderno y una subpágina por clase. Los cambios actualizan las páginas existentes y su sección **Apuntes sincronizados desde Anotador**. Se conservan los bloques personales que agregues fuera de esa sección. La copia es unidireccional: no trae cambios de Notion a Anotador y no elimina de Notion las clases o cuadernos borrados localmente.

La app guarda primero los apuntes locales; espera 15 segundos sin escribir, con un máximo de un minuto mientras seguís editando, para enviar los cambios. Debe estar abierta para sincronizar. Los pendientes se recuperan desde los apuntes guardados al reabrir. Los fallos de conexión se reintentan con espera creciente; los problemas de credenciales o permisos se muestran para corregirlos. Las nuevas versiones se preparan antes de retirar el bloque anterior para conservar la copia previa si falla un envío.

Se incluyen títulos, fechas, texto con formato, listas, explicaciones, capturas y archivos PDF/PPT. Notion organiza las capturas y los adjuntos en una sección propia, sin reproducir las coordenadas libres de la hoja. Los límites de archivo dependen del espacio de Notion: si un archivo excede el límite o no está disponible, se muestra **Sincronizado con avisos**, con el detalle, sin bloquear el resto del contenido. La clave y el estado de sincronización se guardan junto a los datos locales en `notion-sync.json`, fuera del repositorio. No borres este archivo: conserva la relación con las páginas existentes.

Documentación usada: [tokens personales](https://developers.notion.com/guides/connections-and-tokens/personal-access-tokens), [límites y reintentos](https://developers.notion.com/reference/request-limits), [archivos y límites de tamaño](https://developers.notion.com/guides/data-apis/working-with-files-and-media).

Pruebas: `node scripts/test-notion.cjs` verifica el motor con una API simulada, incluidos los fallos después de guardar una petición. `node scripts/test-notion-ui.cjs` prueba la interfaz con datos aislados. No usan claves reales ni envían apuntes a Notion.

Después de compilar, comprobá el paquete antes de abrirlo: `node scripts/check-package.cjs dist-notion/win-unpacked/resources/app.asar`. No modifiques los archivos de `src` mientras se está compilando.

### Word y Google Docs

La opción **Descargar → Word / Docs (.docx)** de una clase o un cuaderno descarga un archivo `.docx` editable para Word o para importar en Google Docs. Incluye títulos, fechas, texto con formato, listas, explicaciones y capturas; los cuadernos se ordenan por fecha y cada clase comienza en una página nueva. Los adjuntos se enumeran como referencias. Las imágenes se acomodan dentro de la página sin conservar la superposición libre del editor. La descarga es local y no crea automáticamente un documento en Google Drive.

### Importar apuntes de Word

Dentro de una clase, **↑ Importar Word** abre un `.docx` y agrega su contenido editable al final sin reemplazar los apuntes existentes. Se conserva una copia del original en los adjuntos. Word antiguo `.doc` y documentos protegidos deben guardarse primero como `.docx` sin contraseña.

La importación conserva títulos, negritas, cursivas, subrayado, tamaños y colores, alineación, listas anidadas, tablas con celdas combinadas e imágenes PNG/JPEG/GIF/WebP. El documento se integra al fondo oscuro, adapta la tinta oscura y elimina fondos blancos, conservando los resaltados de color; se puede editar dentro de él o continuar debajo. La autocorrección no reescribe el texto importado. También se puede volver a exportar a PDF o DOCX; Notion recibe el texto y las imágenes, con las tablas simplificadas por filas.

No reproduce exactamente la maquetación de Word: fuentes no instaladas pueden sustituirse, los encabezados y pies no se importan, las columnas pasan a texto continuo y ecuaciones, objetos o cuadros de texto complejos pueden perder detalles. La app avisa al detectar varios de estos elementos y conserva el archivo original. Los límites de importación son 40 MB de archivo y 160 MB descomprimidos.

Prueba: `node scripts/test-import-docx.cjs` (o con la ruta de un ejecutable empaquetado como argumento).

### Materiales y archivos arrastrados

Arrastrá DOCX, PDF, PPT o PPTX sobre la hoja. Word queda editable al final de la clase; PDF y PowerPoint se copian como material y se abren con la aplicación asociada en Windows. Cada adjunto tiene una **×** para quitarlo de la clase, con confirmación. Quitar el Word original adjunto no elimina su texto importado. Los archivos originales de la PC se conservan.

La exportación DOCX define todos los márgenes de Word y coloca las propiedades de sección al final del cuerpo, evitando los valores inválidos que impedían abrir algunas descargas en Microsoft Word. Prueba de materiales: `node scripts/test-materials.cjs`.

### Traer de Notion (descarga manual)

**↓ Traer de Notion**, en la barra superior, recupera los cuadernos y clases de Anotador dentro de la misma página configurada como destino. Ambas computadoras deben usar esa página y tener permiso para leerla. No busca todo el espacio de Notion ni importa bases de datos o páginas ajenas a esa estructura. No descarga cambios automáticamente: pulsá el botón cuando quieras traer lo de la otra PC.

Se recuperan texto, títulos, listas, tablas, imágenes y adjuntos alojados en Notion. Las imágenes se muestran dentro del texto: Notion no conserva las coordenadas libres originales. Los adjuntos PDF/PPT/DOCX se descargan a la PC; no se ejecutan ni abren solos. Los archivos externos, formatos no compatibles y descargas fallidas aparecen como avisos; una clase con avisos queda protegida frente al envío automático hasta recuperarla sin avisos.

La identificación usa los IDs de las páginas, no sus nombres. Repetir la descarga sin cambios no crea duplicados. Si se reemplaza una versión local, se conserva íntegra como **(copia local)**, incluso sus capturas y archivos. Estas copias no se envían a Notion. La clase recuperada sí puede editarse y enviarse luego por la sincronización normal. No es una fusión automática de cambios entre computadoras; conviene traer antes de continuar editando.

La app bloquea la edición mientras trae, espera los guardados pendientes, comprueba que no haya cambios concurrentes antes de escribir y guarda `notes.json.bak`. Si la lectura falla, conserva los apuntes existentes y pausa el envío programado hasta una nueva acción. Una descarga correcta muestra cuántas clases se agregaron, actualizaron o quedaron iguales.

Pruebas: `node scripts/test-notion-pull.cjs` y `node scripts/test-notion-ui.cjs`. El motor usa una API simulada para verificar IDs estables, copias locales, descarga de medios, fallos de red, edición concurrente, recuperación de estado y repetición sin duplicados.

### Elegir dónde borrar

Al borrar una clase o un cuaderno, el diálogo permite elegir **Solo en esta PC** (predeterminado) o **En esta PC y en Notion**. La primera conserva la página remota y puede recuperarse con Traer de Notion. La segunda requiere conexión y una página vinculada: primero envía esa página a la papelera de Notion y después elimina los apuntes de esta PC. Al borrar un cuaderno también se envían a la papelera sus subpáginas. Las copias locales no tienen página remota: usá Solo en esta PC.

Si falla la conexión, se conservan los apuntes locales y se puede reintentar desde Borrar. Un borrado remoto iniciado sin confirmar bloquea los envíos y descargas de Notion hasta reintentar o elegir Solo en esta PC, incluso después de reiniciar, para no recrear páginas por error. Las copias ya descargadas en otras computadoras se conservan; no se propaga el borrado automáticamente a esos discos.

Pruebas: `node scripts/test-notion-delete.cjs` verifica papelera, fallos de red/disco y reintentos; `node scripts/test-delete.cjs` verifica opciones, cancelación y persistencia desde la interfaz.

La autocorrección también reconoce errores de teclado cercanos en palabras frecuentes (por ejemplo, decoa → decía, buno → bueno y gue → fue). Conserva las palabras válidas y las excepciones personales; las correcciones se pueden revertir desde su marca. Prueba: `node scripts/test-typo-correction.cjs`.

El corrector busca ahora en todo el diccionario español, incluidas formas flexionadas: letras faltantes, sobrantes, cambiadas e inversiones adyacentes. Combina cercanía del teclado y frecuencia de uso para elegir entre candidatos, conserva las palabras válidas y las excepciones personales, y evita decidir si las alternativas quedan muy parejas. Se corrigen al terminar la palabra; no realiza interpretación semántica de la frase. Usa localmente la lista española de FrequencyWords/OpenSubtitles2018 (50.000 entradas, CC BY-SA 4.0; fuente y atribución en `src/assets/es-frequency-LICENSE.txt`). Prueba ampliada: `node scripts/test-spelling-typos.cjs`.

### Capturas junto al cursor

Al pegar una captura con Ctrl+V se ubica debajo de la línea del cursor, también en páginas largas, y conserva su proporción. La imagen permanece detrás del texto. El control **Mover captura** y la esquina **↘** están por encima del texto para permitir seleccionarla, moverla y redimensionarla aunque haya párrafos superpuestos. Los controles no se guardan como contenido ni aparecen en PDF/Word. Prueba: `node scripts/test-screenshot-position.cjs`.

### Dónde se guardan los apuntes y las copias de respaldo

Todo queda en la carpeta de datos de la app (`%APPDATA%\Anotador` en Windows):

- `notes.json`: cuadernos, clases y la posición de cada captura. Ya no contiene las imágenes, así que se mantiene liviano.
- `captures/`: una imagen por captura, con nombre según su contenido. Si la misma imagen se pega dos veces, se guarda una sola vez.
- `attachments/`: los PDF y PowerPoint adjuntos.
- `notes.json.bak`: la versión anterior al último guardado.
- `backups/notes-AAAA-MM-DD.json`: una copia por día de uso, de los últimos 14 días.
- `backups/antes-de-mover-capturas-AAAA-MM-DD.json`: el `notes.json` original, con las capturas adentro, guardado una sola vez al actualizar desde una versión anterior. No se borra automáticamente.

Al abrir una versión con este cambio, las capturas guardadas dentro de `notes.json` se pasan solas a `captures/`; las clases ya sincronizadas con Notion no se vuelven a subir por eso. Si `notes.json` no se puede leer, la app lo conserva como `notes.json.dañado-…` y recupera la copia buena más reciente (`.bak` o `backups/`). Una captura se borra de `captures/` recién cuando ya no aparece en `notes.json` ni en ninguna copia de respaldo y pasaron al menos dos días. Prueba: `node scripts/test-storage.cjs`.

Para restaurar una copia a mano: cerrá Anotador, reemplazá `notes.json` por la copia elegida y volvé a abrir la app. Las imágenes de documentos de Word o de Notion importados siguen dentro del texto de la clase.
