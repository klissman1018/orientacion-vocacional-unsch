# DESIGN.md — Sistema de diseño "Ruta Wari"

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Versión:** 1.1 · **Fecha:** 27/11/2026 · **Rediseño guinda:** 16/12/2026 (ver §15)
**Prototipos aprobados:** lienzo "Orientación Vocacional UNSCH — Propuestas visuales", página *Flujo de descubrimiento* (pasos 1 a 5), página *Didáctico · Ruta Wari* y página *Versión PC*.

> **Para los agentes (Claude Code):** este archivo es la fuente de verdad visual del frontend. Antes de crear o modificar cualquier componente o pantalla, léelo y respétalo. Si una decisión no está aquí, elige lo más coherente con estas reglas y propón agregarla a este archivo. Se complementa con los skills `frontend-design` (Anthropic) y `emil-design-eng` (Emil Kowalski).

---

## 1. Personalidad

| Es | No es |
|---|---|
| **Didáctico**: enseña paso a paso, una decisión por pantalla | Un formulario largo o un panel administrativo |
| **Juvenil y cálido**: habla de tú, celebra los avances | Infantil ni condescendiente |
| **Lúdico con propósito**: racha, XP y etapas para motivar | Un juego que castiga (sin vidas, sin "respuesta incorrecta") |
| **Local**: Wari, la vicuña de Ayacucho, guía el camino | Genérico, intercambiable con cualquier app |
| **Honesto**: siempre explica *por qué* recomienda algo | Una caja negra que "decide" por el joven |

**Frase guía:** *"De lo que te apasiona a tu carrera, paso a paso."*

---

## 2. Colores

Tema claro por defecto. Fondo blanco, bandas guinda, acentos cálidos y saturados, tinta guinda muy oscura en lugar de negro puro.

### 2.1 Tokens

| Token | Hex | Uso |
|---|---|---|
| `--naranja-500` | `#FF8A3D` | **Acción principal**: botón primario, nodo actual de la ruta, medidor de compatibilidad |
| `--naranja-700` | `#D96A1F` | Borde inferior ("profundidad") de opciones naranjas; los botones ya no lo usan |
| `--naranja-texto` | `#B4500F` | Texto naranja sobre blanco o sobre `--naranja-50` |
| `--naranja-100` | `#FFD9BD` | Bordes de tarjetas destacadas |
| `--naranja-50` | `#FFF3E8` | Fondo de tarjetas destacadas y cabecera de la ficha |
| `--turquesa-500` | `#1FB5A5` | **Progreso y selección**: barras de avance, opción elegida, etapa completada |
| `--turquesa-700` | `#16897D` | Borde inferior de elementos turquesa |
| `--turquesa-texto` | `#0F5F57` | Texto sobre `--turquesa-50` |
| `--turquesa-50` | `#E3F7F4` | Fondo de opción seleccionada y chips de coincidencia |
| `--amarillo-400` | `#FFC93C` | **Recompensa**: XP, logros, pompón de Wari |
| `--amarillo-texto` | `#8A6400` | Texto amarillo sobre blanco |
| `--morado-600` | `#6A4FC9` | Solo el confeti de Wari (la mascota se reutiliza tal cual); ninguna pantalla lo usa |
| `--guinda-900` | `#3A0A1E` | **Portada** y anillo interior del foco |
| `--guinda-700` | `#7A1633` | **Bandas, selección y enlaces** |
| `--guinda-pista` | `#A24A64` | Pista de barras de avance sobre guinda |
| `--sobre-guinda` | `#FFFFFF` | Texto sobre guinda |
| `--sobre-guinda-suave` | `#F0DDE3` | Texto secundario sobre guinda |
| `--tinta` | `#3A0A1E` | Texto principal |
| `--tinta-suave` | `#6E4453` | Texto secundario |
| `--tinta-tenue` | `#6E4453` | Notas y ayudas (mínimo 13 px) |
| `--borde` | `#E3D5DA` | Líneas finas, opciones y separadores |
| `--borde-fuerte` | `#D9C6CD` | Borde inferior de elementos neutros |
| `--borde-campo` | `#8A6873` | Borde de campos de texto (1.5 px) y del botón secundario |
| `--pista` | `#EFE3E7` | Pista de barras de avance sobre blanco |
| `--fondo` | `#FFFFFF` | Fondo de pantalla y de los campos |
| `--fondo-sutil` | `#F7EFF2` | Paneles planos y filas de listas |
| `--error` | `#A3121F` | Mensajes y bordes de error |
| `--sobre-naranja` | `#2A1A10` | Texto e iconos **sobre** naranja (contraste ≥ 7:1) |
| `--sobre-turquesa` | `#06312C` | Texto **sobre** turquesa |

### 2.2 Reglas de color

- **Una sola acción naranja por pantalla.** Si hay dos botones, el secundario es neutro.
- **Nunca texto blanco sobre naranja o turquesa**: no alcanza el contraste AA. Se usa `--sobre-naranja` / `--sobre-turquesa`.
- Turquesa = "ya hiciste / cumpliste esto". Naranja = "haz esto ahora". Amarillo = "ganaste algo". Guinda = "dónde estás" y "lo que elegiste".
- Sobre guinda el texto es blanco (`--sobre-guinda`); el botón primario sigue naranja y el secundario pasa a contorno blanco.
- Los errores usan `--error`, con icono y texto, no el naranja.
- Los estados no se distinguen solo por color: la opción elegida también cambia su borde y su icono.

---

## 3. Tipografía

**Familia única:** [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk) variable (licencia SIL OFL 1.1), autoalojada con `@fontsource-variable/schibsted-grotesk`. Pesos 400 a 900 en un solo archivo. Reemplaza a Nunito desde el rediseño guinda.

| Estilo | Tamaño / peso / interlineado | Uso |
|---|---|---|
| `display` | 36–52 px · 800 · 1.04 · espaciado -0.035em | Título de la portada |
| `h1` | 27–36 px · 800 · 1.12 · espaciado -0.025em | Título de pantalla |
| `h2` | 20 px · 800 · 1.25 (28–40 px en secciones de portada) | Títulos de sección |
| `pregunta` | 19 px · 700 · 1.35 | Texto de Wari |
| `cuerpo` | 17 px · 400 · 1.5 | Párrafos y descripciones |
| `boton` | 18 px · 700 | Botones, sin mayúsculas forzadas |
| `etiqueta-campo` | 17 px · 700 | Etiquetas de campos |
| `pequeño` | 15 px · 400 | Chips, listas, ayudas |
| `etiqueta` | 12 px · 700 · MAYÚSCULAS · espaciado 1 px | Etiquetas de contexto ("PASO 2 DE 4") |
| `numero` | 24–36 px · 800 | Porcentajes y números de pasos |

Nunca menos de 12 px. Pesos: 800 en títulos, 700 en botones y etiquetas, 400 en párrafos.

---

## 4. Espaciado, formas y profundidad

- **Escala de espaciado (px):** 4 · 6 · 8 · 10 · 12 · 14 · 16 · 18 · 22. El margen lateral de pantalla es **18 px**; el espacio entre bloques, **14 px**.
- **Radios:** 10 (chips) · 8 (botones, botones pequeños, campos y opciones) · 0 (paneles y bandas) · círculo (nodos de la ruta, avatares). La hoja inferior conserva esquinas propias (16 px arriba en el celular, 12 px como modal).
- **Bordes:** 2 px sólidos; 1.5 px `--borde-campo` en los campos. Sin sombras.
- **Planos (rediseño guinda):** las tarjetas se reemplazan por **bandas de color, paneles planos y líneas finas**. Los botones ya no llevan el borde inferior grueso: al presionar se encogen a `scale(0.97)`.
- **Profundidad "física" (retirada):** ya no hay borde inferior grueso en ninguna pantalla; se quitaron `--profundidad`, `--profundidad-presionada` y `--desplazamiento-presion`.

```css
.boton-primario {
  min-height: 56px;
  background: var(--naranja-500);
  border-radius: 8px;
  color: var(--sobre-naranja);
  font: 700 18px / 1.2 var(--fuente);
}
.boton-primario:active {
  transform: scale(0.97);
}
```

---

## 5. Componentes

| Componente | Especificación | Dónde se ve |
|---|---|---|
| **Botón primario** | Alto 56 px, radio 8, naranja plano, texto 18 px · 700 sin mayúsculas forzadas | "Crear mi cuenta", "Ingresar" |
| **Botón secundario** | Alto 56 px, radio 8, blanco con borde de 2 px y texto `--guinda-700` | "Comparar", "No es para mí" |
| **Botón sobre guinda** | Como el secundario, pero transparente con borde y texto blancos | "Ya tengo cuenta" en la portada |
| **Botón deshabilitado** | Fondo `--borde`, texto `--tinta-tenue`; el texto explica qué falta ("Elige al menos una") | Paso 1 sin selección |
| **Campo de texto** | Alto 54 px, fondo blanco, borde de 1.5 px `--borde-campo`, radio 8; con error, borde de 2 px `--error` | Ingreso, registro, perfil |
| **Opción seleccionable** | Alto ≥ 56 px, radio 14–16, borde de 2 px + inferior de 5 px; seleccionada: fondo `--turquesa-50`, borde turquesa | Pasiones, respuestas del test |
| **Voto sí / no** | Dos botones de 44 × 44 px con ✓ y ✗; el elegido se rellena (turquesa para sí, gris para no) | Actividades de una carrera |
| **Tarjeta** | Borde de 2 px `--borde`, radio 16–22, padding 14–18; destacada: fondo `--naranja-50` | Carrera actual, conclusión |
| **Chip** | Radio 10–12, padding 4–6 × 10–12, texto 12–13 px · 800 | Coincidencias, cursos, lugares de trabajo |
| **Barra de progreso** | Alto 14–16 px, radio completo, pista `--borde`, relleno turquesa; texto "Paso N de 4" al lado | Cabecera de cada paso |
| **Medidor de compatibilidad** | Tarjeta naranja-50 con número grande (24 px · 900), barra naranja y una frase que explica qué falta | Explorar carrera |
| **Pestañas** | Altura 44 px, activa con subrayado naranja de 4 px y texto `--naranja-texto` | Ficha de carrera |
| **Burbuja de Wari** | Wari a la izquierda (62–84 px) y burbuja con borde de 2 px y radio 16 | Inicio, preguntas, pasos |
| **Nodo de la ruta** | Círculo de 60 px con borde inferior de 6 px; completado = turquesa ✓, actual = naranja ▶ más grande con halo, bloqueado = gris 🔒 | Inicio |
| **Navegación inferior** | Iconos de 26 px con texto visible debajo (Inicio, Perfil, Cuenta), en áreas de al menos 72 × 56 px; el activo con fondo naranja-50, borde y texto `--naranja-texto` | Inicio |

---

## 6. Wari, la vicuña guía

Mascota original del proyecto, inspirada en la vicuña de Ayacucho (Reserva Nacional de Pampa Galeras), con **chullo naranja, franja turquesa y pompón amarillo**.

| Expresión | Cuándo |
|---|---|
| **Normal** (ojos abiertos, sonrisa) | Explica, pregunta o guía |
| **Celebra** (ojos cerrados en arco, boca abierta, confeti) | Al completar una etapa o llegar a la conclusión |

**Reglas:**
- Wari habla en primera persona del plural ("descubrimos", "veamos") y siempre en frases cortas.
- Aparece como máximo **una vez por pantalla**.
- Nunca regaña ni se muestra triste por una respuesta.
- Se dibuja como SVG propio, con `role="img"` y `aria-label`.

**Colores del pelaje** (tonos de la vicuña; el chullo usa los tokens de la sección 2):

| Token | Hex | Uso |
|---|---|---|
| `--wari-pelaje` | `#D99A5B` | Cabeza y cuello |
| `--wari-pelaje-oscuro` | `#B8773D` | Orejas |
| `--wari-pelaje-claro` | `#F7E6CF` | Hocico, interior de las orejas y pecho |

Son exclusivos de Wari: no se usan en otros componentes.

---

## 7. Voz y tono

- **Tú**, español neutro peruano, cálido y directo. Ejemplos: "¿Qué te gusta hacer?", "¿Te ves haciendo esto?".
- Frases de máximo 2 líneas en el celular.
- **Sin juicios:** "No hay respuestas buenas ni malas: responde lo que sientes."
- **Siempre explicar:** toda recomendación muestra "¿Cómo llegamos aquí?" o los factores (RN-03).
- **Aviso orientativo** en toda conclusión: "Es una orientación, no una decisión final. Conversa con un orientador antes de postular." (RN-05)
- Botones con verbos de acción: "Ver carreras parecidas", "Explorar las que me interesan", "Guardar carrera".

---

## 8. Gamificación

| Sí | No |
|---|---|
| Racha de días, XP por etapa, etapas que se desbloquean | Vidas, castigos o temporizadores que presionan |
| Celebrar al terminar una etapa | Rankings públicos que comparan a los jóvenes |
| Permitir cambiar de opinión (RN-11) | Bloquear el avance por "respuestas incorrectas" |

---

## 9. Movimiento (se aplica con `emil-design-eng`)

- **Presionar:** `translateY(3px)` + borde inferior reducido, 100–150 ms.
- **Entradas:** curva *ease-out* (por ejemplo `cubic-bezier(0.23, 1, 0.32, 1)`), 200–300 ms. Nunca *ease-in* en entradas.
- **Cambio de pregunta o de carrera:** desliza la tarjeta actual hacia afuera y entra la siguiente desde el lado opuesto.
- **Medidor de compatibilidad:** anima el ancho de la barra y el número al votar.
- **Celebración:** confeti breve (≤ 1 s) y un pequeño rebote de Wari.
- Respetar `prefers-reduced-motion`: sin desplazamientos, solo cambios de opacidad.
- Animar solo `transform` y `opacity`.

---

## 10. Accesibilidad (WCAG 2.1 AA)

- Contraste ≥ 4.5:1 para texto normal (los tokens de la sección 2 ya lo cumplen en sus combinaciones indicadas).
- Áreas táctiles ≥ 44 × 44 px.
- Elementos reales: `<button>`, `<a href>`, `<label>` + `<input>`. Las opciones múltiples usan `aria-pressed`, las únicas `role="radio"` y las pestañas `role="tab"`.
- Iconos decorativos con `aria-hidden="true"`; iconos solos con `aria-label`.
- Barras de progreso con `role="progressbar"` y `aria-valuenow`.
- Foco visible: contorno de 3 px `--turquesa-500` con separación de 2 px, más un anillo de 2 px `--guinda-900` pegado al elemento, para que se vea sobre blanco y sobre guinda.
- Las fotos llevan `alt` descriptivo (ver `frontend/src/assets/fotos/README.md`).
- Toda animación respeta `prefers-reduced-motion`.

---

## 11. Prohibido (para que no parezca hecho por IA)

- Degradados morados o azules de fondo y efectos de vidrio.
- Tarjetas con borde de color solo a la izquierda.
- Emojis como iconos (usar SVG de trazo, 2–3 px).
- Sombras difusas grandes (`box-shadow` con blur); la jerarquía la dan las bandas, los paneles planos y las líneas finas.
- Fuentes Inter, Roboto o del sistema como tipografía de marca.
- Paneles con muchas tarjetas iguales en cuadrícula: **una decisión por pantalla**.
- Texto de relleno ("Lorem ipsum") o cifras inventadas en producción.

---

## 12. Tokens en CSS

```css
:root {
  /* Color */
  --naranja-500: #FF8A3D;  --naranja-700: #D96A1F;  --naranja-texto: #B4500F;
  --naranja-100: #FFD9BD;  --naranja-50: #FFF3E8;
  --turquesa-500: #1FB5A5; --turquesa-700: #16897D; --turquesa-texto: #0F5F57; --turquesa-50: #E3F7F4;
  --amarillo-400: #FFC93C; --amarillo-texto: #8A6400;
  --morado-600: #6A4FC9; /* solo confeti de Wari */
  --guinda-900: #3A0A1E;   --guinda-700: #7A1633; --guinda-pista: #A24A64;
  --sobre-guinda: #FFFFFF; --sobre-guinda-suave: #F0DDE3;
  --tinta: #3A0A1E; --tinta-suave: #6E4453; --tinta-tenue: #6E4453;
  --borde: #E3D5DA; --borde-fuerte: #D9C6CD; --borde-campo: #8A6873; --pista: #EFE3E7;
  --fondo: #FFFFFF; --fondo-sutil: #F7EFF2; --error: #A3121F;
  --sobre-naranja: #2A1A10; --sobre-turquesa: #06312C;
  --wari-pelaje: #D99A5B; --wari-pelaje-oscuro: #B8773D; --wari-pelaje-claro: #F7E6CF;

  /* Tipografía */
  --fuente: 'Schibsted Grotesk Variable', 'Schibsted Grotesk', system-ui, sans-serif;

  /* Forma */
  --radio-chip: 10px; --radio-boton: 8px; --radio-boton-pequeno: 8px; --radio-opcion: 8px;
  --borde-ancho: 2px; --borde-campo-ancho: 1.5px;

  /* Anchos máximos */
  --ancho-contenido: 1280px; --ancho-test: 1120px; --ancho-formulario: 520px;

  /* Espaciado */
  --margen-pantalla: 18px; --espacio-bloque: 14px;

  /* Movimiento */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --duracion-presion: 120ms; --duracion-entrada: 250ms;
}
```

---

## 13. Skills recomendados en Claude Code

Instalar en la carpeta del proyecto antes de programar el frontend:

```text
/plugin install frontend-design@claude-plugins-official
npx skills@latest add emilkowalski/skills
```

- `frontend-design`: evita la estética genérica al construir pantallas.
- `emil-design-eng`, `mobile-native` y `break-ui`: movimiento, sensación nativa en el celular y pruebas con datos extremos.
- `learn-taste`: convierte las correcciones de diseño de cada sesión en reglas nuevas para **este** archivo.

---

## 14. Pantallas grandes (≥ 1024 px)

Prototipo aprobado: página *Versión PC* del lienzo de diseño. Requerimientos: RF-30 y RF-31 (funcionalidad F13).

### 14.1 Layout de 3 columnas

Se aplica en **bienvenida**, **registro** e **inicio de sesión**:

| Columna | Ancho | Contenido |
|---|---|---|
| Izquierda · "Tu universidad" | Flexible | Foto del campus de la UNSCH, texto "Ayacucho · desde 1677" y "{N} carreras te esperan" (N calculado, ver §14.3) |
| Central | 460 px fijos | El contenido actual de la pantalla (el mismo de la versión móvil) |
| Derecha · carrusel | Flexible | Universidades públicas del Perú |

### 14.2 Carrusel de universidades públicas

- Cada diapositiva muestra **foto**, **ciudad**, **nombre** de la universidad y un chip **"Carrera emblemática"**.
- Navegación con **flechas de 44 px** (objetivo táctil mínimo) y **puntos** indicadores.
- **Avance automático cada 6 s**; se **pausa** al pasar el mouse (y al recibir foco con teclado) y se **desactiva** con `prefers-reduced-motion: reduce`.

### 14.3 Reglas

- Fotos **solo con licencia libre** (Wikimedia Commons CC BY o CC BY-SA) o **propias**.
- **Crédito visible** de autor y licencia en cada foto.
- **Nunca** logos ni escudos oficiales de las universidades.
- En pantallas **menores de 1024 px** los paneles laterales se ocultan y solo queda la columna central.
- **Ninguna cifra va escrita a mano.** El número de "{N} carreras te esperan" es la cantidad de carreras **activas** de la universidad en la base de datos: el `total` de `GET /carreras/opciones` (el mismo que alimenta los selectores, con caché de 5 min). Si la universidad abre o cierra una carrera, el panel cambia solo. Mientras carga, o si la consulta falla, se muestra "Conoce sus carreras" (sin número), nunca un valor fijo de respaldo.

---

## 15. Rediseño guinda (diciembre de 2026)

Rediseño visual aprobado por el dueño del proyecto. Cambia solo lo visible (colores, letra, fotos y distribución); rutas, textos, validaciones y lógica no cambian. Se aplica por grupos de pantallas en la rama `rediseno-visual`.

- **Portada (`/`):** banda `--guinda-900` con la foto a la derecha fundida con un degradado al guinda; debajo, la sección "Así empieza tu camino" con foto y 3 pasos numerados en `--guinda-700`.
- **Formularios (`/ingresar` y registro):** foto a la izquierda (46 %) y formulario a la derecha, de 520 px como máximo; "Volver" arriba como icono de 44 × 44 px.
- **Anchos máximos:** 1280 px para el contenido, 1120 px para el test y 520 px para los formularios.
- **Celular (≤ 820 px):** la foto pasa arriba con poca altura (o, en la portada, debajo del texto), el contenido queda en una columna y el menú se mantiene abajo. En computadora el menú va arriba.
- **Pantallas de ancho completo:** la página lleva el atributo `data-pantalla-completa` y el layout público le quita su ancho y márgenes.
- **Fotos:** en `frontend/src/assets/fotos/`, en WebP, con nombres fáciles de sustituir; su origen y texto alternativo están en el README de esa carpeta.
- **Wari:** sobre guinda o junto al título aparece sin burbuja (`<BurbujaWari sinBurbuja>`); la burbuja sigue en las pantallas no migradas.
- **Registro:** cabecera con "Volver", "Paso n de 3" y una barra plana de 8 px (pista `--pista`, relleno turquesa). Cada paso tiene su foto.
- **Opción seleccionable:** alto ≥ 96 px, borde de 2 px `--borde-fuerte`, radio 8, sin borde inferior grueso; la elegida se pinta de `--guinda-700` con texto blanco y el indicador pasa a círculo naranja con ✓.
- **Casilla:** borde de 2 px `--borde-campo`, radio 4; marcada, fondo `--guinda-700` con ✓ blanco.
- **Reglas de contraseña:** pendiente, círculo `--borde-fuerte` con punto; cumplida, círculo `--turquesa-700` con ✓ blanco y texto `--turquesa-texto` en 700.
- **Navegación del usuario:** en el celular, fija abajo; en computadora (≥ 821 px), cabecera arriba con "Orientación vocacional UNSCH". El destino activo tiene fondo `--guinda-700` y texto blanco. Hay un enlace "Saltar al contenido".
- **Inicio (`/inicio`):** banda `--guinda-700` con Wari, el saludo y el test (foto a la derecha solo en computadora); debajo, "Tu perfil" con barra turquesa y botón secundario, y "Te falta" en un panel `--naranja-50`.
- **Perfil (`/perfil`):** banda guinda con el título y "Tu avance" (barra naranja sobre `--guinda-pista`); "Te falta" en un panel `--naranja-50` al costado, con Wari y enlaces a cada sección; secciones separadas por líneas finas, campos en dos columnas en computadora y "Guardar" naranja por sección (así lo muestra la maqueta aprobada).
- **Botón secundario:** contorno y texto `--guinda-700` sobre blanco.
- **Hoja inferior / modal:** fondo velado guinda, botón "Cerrar" con contorno guinda, esquinas de 16 px (12 px como modal en computadora).
- **Test (`/test`):** introducción con foto a la izquierda y texto sobre `--guinda-700` (Wari junto al título, aviso orientativo en panel `--naranja-50`). En los pasos, banda guinda con Wari, título, barra naranja sobre `--guinda-pista`, "Paso n de 7" y el contador; cada actividad en una fila (enunciado a la izquierda, escala de 5 opciones a la derecha; en el celular, la escala debajo). Opción elegida en `--guinda-700` con texto blanco y punto naranja. Ancho máximo de 1120 px.
- **Resultado (`/test/resultado`):** banda guinda con Wari celebrando; "Tu código" en panel `--turquesa-50` junto al gráfico; carreras debajo, separadas por una línea fina.
- **Aviso orientativo:** panel plano `--naranja-50` con icono guinda (antes morado).
- **Pantallas sin maqueta (base común `shared/ui/pantalla-banda.module.css`):** banda `--guinda-700` con el título en blanco (y Wari sin burbuja donde ya estaba) y debajo un cuerpo blanco con paneles planos `--fondo-sutil`; sin fotos. Anchos: 880 px (cuenta), 600 px (`angosto`: contraseña, eliminar, cancelar eliminación, aceptar documentos) y 760 px (`lectura`: términos y política).
- **Cuenta, contraseña y eliminación:** "Tu acceso" y "Documentos" en dos paneles lado a lado (uno debajo del otro en el celular); la zona "Eliminar mi cuenta" separada por una línea fina; el plazo para arrepentirse en panel plano claro (antes borde morado). Enlaces en `--guinda-700`.
- **Documentos legales:** "Volver" y el título sobre la banda; versión en `--sobre-guinda-suave`; el aviso de borrador en panel plano `--naranja-50`.
- **Administración y orientador:** cabecera blanca de 72 px con la marca en `--guinda-700` (antes etiqueta morada) y enlaces con el activo en fondo guinda y texto blanco. `/admin/usuarios`: banda con título, cantidad y "Crear cuenta"; tabla con línea fina de 1 px y cabecera `--fondo-sutil` (tarjetas planas en el celular); acciones de fila y paginador con contorno guinda; estado "pendiente de eliminación" en `--naranja-50` con texto guinda (antes morado). `/admin/usuarios/nuevo` y `/orientador` sobre la base de banda; "Muy pronto" en panel plano con candado guinda.
- **404 y sin permiso:** toda la pantalla en `--guinda-700`; Wari sin burbuja dice su frase en `--sobre-guinda-suave` (20 px), el título en blanco y "Ir al inicio" naranja.
- **Avisos (carga, error, vacío, éxito):** paneles planos sin borde (`--fondo-sutil`, `--naranja-50`, `--turquesa-50`); el icono de "vacío" en guinda.
- **Franja del entorno de pruebas:** `--pista` con línea inferior guinda (antes morado). **"Saltar al contenido":** guinda con texto blanco al enfocarlo.
- **Tokens retirados:** `--morado-50`, `--icono-inactivo`, `--radio-tarjeta`, `--profundidad`, `--profundidad-presionada` y `--desplazamiento-presion`. `--radio-boton-pequeno` pasa a 8 px.
- **Paneles (ajustes):** todos los paneles llevan una línea de color de 4 px arriba (`--panel-linea`) y un fondo más intenso que `--fondo-sutil`: guinda (`--panel` #F1E3E8, línea `--guinda-700`, título en guinda) para información y acciones; naranja (`--panel-naranja` #FFE6D1, línea `--naranja-700`) para lo que falta, el aviso orientativo, el test en el perfil, el borrador legal y los errores; turquesa (`--panel-turquesa` #D4F1EC, línea `--turquesa-700`) para el código del resultado y el éxito. Lado a lado van a la misma altura (inicio, cuenta, resultado). Tinta, tinta suave, guinda, error y turquesa de texto pasan AA sobre los tres fondos; `--naranja-texto` no, así que no se usa dentro de un panel.
- **Saludo de `/inicio`:** "¡Hola, <nombre>!" con el primer nombre del perfil; si no hay, uno derivado del correo (de las palabras antes de la @, solo sus letras, la primera con 2 letras o más, capitalizada); si ninguna tiene 2 letras, "¡Hola!" (`features/inicio/saludo.ts`).
