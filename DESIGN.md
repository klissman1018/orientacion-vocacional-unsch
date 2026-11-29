# DESIGN.md — Sistema de diseño "Ruta Wari"

**Proyecto:** Sistema Inteligente de Orientación Vocacional y Académico — UNSCH
**Versión:** 1.0 · **Fecha:** 27/11/2026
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

Tema claro por defecto. Fondo blanco, acentos cálidos y saturados, tinta violeta oscura en lugar de negro puro.

### 2.1 Tokens

| Token | Hex | Uso |
|---|---|---|
| `--naranja-500` | `#FF8A3D` | **Acción principal**: botón primario, nodo actual de la ruta, medidor de compatibilidad |
| `--naranja-700` | `#D96A1F` | Borde inferior ("profundidad") de elementos naranjas |
| `--naranja-texto` | `#B4500F` | Texto naranja sobre blanco o sobre `--naranja-50` |
| `--naranja-100` | `#FFD9BD` | Bordes de tarjetas destacadas |
| `--naranja-50` | `#FFF3E8` | Fondo de tarjetas destacadas y cabecera de la ficha |
| `--turquesa-500` | `#1FB5A5` | **Progreso y selección**: barras de avance, opción elegida, etapa completada |
| `--turquesa-700` | `#16897D` | Borde inferior de elementos turquesa |
| `--turquesa-texto` | `#0F5F57` | Texto sobre `--turquesa-50` |
| `--turquesa-50` | `#E3F7F4` | Fondo de opción seleccionada y chips de coincidencia |
| `--amarillo-400` | `#FFC93C` | **Recompensa**: XP, logros, pompón de Wari |
| `--amarillo-texto` | `#8A6400` | Texto amarillo sobre blanco |
| `--morado-600` | `#6A4FC9` | **Contexto**: etiquetas de sección ("EXPLORANDO 1 DE 2"), perfil RIASEC |
| `--morado-50` | `#F1ECFB` | Fondo de chips de cursos y avatares |
| `--tinta` | `#2E2A3B` | Texto principal |
| `--tinta-suave` | `#5E5870` | Texto secundario |
| `--tinta-tenue` | `#6E6880` | Notas y ayudas (mínimo 13 px) |
| `--icono-inactivo` | `#8C849E` | **Solo iconos** e indicadores, nunca texto pequeño |
| `--borde` | `#EEEAF3` | Bordes de tarjetas, opciones y separadores |
| `--borde-fuerte` | `#D9D3E3` | Borde inferior de elementos neutros |
| `--fondo` | `#FFFFFF` | Fondo de pantalla |
| `--fondo-sutil` | `#FAF9FC` | Campos de texto y filas de listas |
| `--sobre-naranja` | `#2A1A10` | Texto e iconos **sobre** naranja (contraste ≥ 7:1) |
| `--sobre-turquesa` | `#06312C` | Texto **sobre** turquesa |

### 2.2 Reglas de color

- **Una sola acción naranja por pantalla.** Si hay dos botones, el secundario es neutro.
- **Nunca texto blanco sobre naranja o turquesa**: no alcanza el contraste AA. Se usa `--sobre-naranja` / `--sobre-turquesa`.
- Turquesa = "ya hiciste / elegiste esto". Naranja = "haz esto ahora". Amarillo = "ganaste algo". Morado = "dónde estás".
- Los estados no se distinguen solo por color: la opción elegida también cambia su borde y su icono.

---

## 3. Tipografía

**Familia única:** [Nunito](https://fonts.google.com/specimen/Nunito) (Google Fonts), pesos 600, 700, 800 y 900. Redondeada, legible en celular y con carácter amable.

| Estilo | Tamaño / peso / interlineado | Uso |
|---|---|---|
| `display` | 30 px · 900 · 1.1 | Celebraciones ("¡Etapa completada!") |
| `h1` | 24–27 px · 900 · 1.15 | Título de pantalla |
| `h2` | 18 px · 900 · 1.2 | Títulos de sección |
| `pregunta` | 18–19 px · 800–900 · 1.3 | Texto de Wari en la burbuja |
| `cuerpo` | 15 px · 700 · 1.45 | Párrafos y descripciones |
| `boton` | 15–17 px · 900 | Botones; el primario va en MAYÚSCULAS |
| `pequeño` | 13–14 px · 700–800 | Chips, listas, ayudas |
| `etiqueta` | 12 px · 900 · MAYÚSCULAS · espaciado 1 px | Etiquetas de contexto ("PASO 2 DE 4") |
| `numero` | 24–36 px · 900 | Porcentajes de compatibilidad |

Nunca menos de 12 px. Nunca peso menor a 600.

---

## 4. Espaciado, formas y profundidad

- **Escala de espaciado (px):** 4 · 6 · 8 · 10 · 12 · 14 · 16 · 18 · 22. El margen lateral de pantalla es **18 px**; el espacio entre bloques, **14 px**.
- **Radios:** 10 (chips) · 12 (botones pequeños) · 14–16 (botones y opciones) · 18–22 (tarjetas grandes) · círculo (nodos de la ruta, avatares).
- **Bordes:** 2 px sólidos. Sin sombras difusas.
- **Profundidad "física":** los elementos presionables tienen un **borde inferior más grueso y más oscuro** (4–6 px) que simula volumen. Es la firma visual del sistema.

```css
.boton-primario {
  background: var(--naranja-500);
  border-bottom: 5px solid var(--naranja-700);
  border-radius: 16px;
  color: var(--sobre-naranja);
}
.boton-primario:active {
  transform: translateY(3px);
  border-bottom-width: 2px;
}
```

---

## 5. Componentes

| Componente | Especificación | Dónde se ve |
|---|---|---|
| **Botón primario** | Alto 54 px, ancho completo, naranja con borde inferior de 5 px, texto 16–17 px · 900 en mayúsculas | "CONTINUAR", "VER CARRERAS PARECIDAS" |
| **Botón secundario** | Alto 50–54 px, blanco, borde de 2 px `--borde` + borde inferior de 5 px `--borde-fuerte` | "Comparar", "No es para mí" |
| **Botón deshabilitado** | Fondo `--borde`, texto `--tinta-tenue`, sin borde inferior; el texto explica qué falta ("ELIGE AL MENOS UNA") | Paso 1 sin selección |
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
- Foco visible: contorno de 3 px `--turquesa-500` con separación de 2 px.

---

## 11. Prohibido (para que no parezca hecho por IA)

- Degradados morados o azules de fondo y efectos de vidrio.
- Tarjetas con borde de color solo a la izquierda.
- Emojis como iconos (usar SVG de trazo, 2–3 px).
- Sombras difusas grandes (`box-shadow` con blur); la profundidad es el borde inferior.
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
  --morado-600: #6A4FC9;   --morado-50: #F1ECFB;
  --tinta: #2E2A3B; --tinta-suave: #5E5870; --tinta-tenue: #6E6880; --icono-inactivo: #8C849E;
  --borde: #EEEAF3; --borde-fuerte: #D9D3E3; --fondo: #FFFFFF; --fondo-sutil: #FAF9FC;
  --sobre-naranja: #2A1A10; --sobre-turquesa: #06312C;
  --wari-pelaje: #D99A5B; --wari-pelaje-oscuro: #B8773D; --wari-pelaje-claro: #F7E6CF;

  /* Tipografía */
  --fuente: 'Nunito', system-ui, sans-serif;

  /* Forma */
  --radio-chip: 10px; --radio-boton: 16px; --radio-tarjeta: 20px;
  --borde-ancho: 2px; --profundidad: 5px;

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
