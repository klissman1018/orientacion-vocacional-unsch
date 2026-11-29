# Reglas de validación compartidas · F01

Son la fuente única para los DTOs (`class-validator`) del backend y los esquemas Zod del frontend. Ambas implementaciones MUST pasar los mismos casos de `tests/fixtures/reglas-validacion.json` (research R-15).

| Campo | Regla | Mensaje (es-PE, tú) |
|---|---|---|
| `email` | `trim` + minúsculas; formato de correo; ≤ 254 caracteres | "Escribe un correo válido, por ejemplo nombre@correo.com." |
| `password` / `nueva` / `passwordTemporal` | ≥ 8 caracteres; ≤ 72 bytes en UTF-8; al menos una letra (`\p{L}`); al menos un número (`\p{N}`) | Lista de reglas que se marcan en vivo: "Al menos 8 caracteres" · "Al menos una letra" · "Al menos un número" |
| `rol` (registro) | `postulante` o `estudiante` | "Elige si eres postulante o estudiante." |
| `anioNacimiento` | entero; `añoActual − valor` entre 14 y 100 | < 14: ver el código `menor_de_14`; > 100: "Revisa el año de nacimiento." |
| `declaracionTutor` | `true` si la edad está entre 14 y 17 | ver el código `tutor_requerido` |
| `emailTutor` | opcional; formato de correo; distinto del `email` del usuario | "Escribe un correo válido para tu tutor o déjalo vacío." |
| `consentimientos.*Version` | entero ≥ 1 (lo controla la casilla, que no viene marcada) | "Para continuar, acepta los términos y la política de privacidad." |
| `nombres`, `apellidos` | `trim`; 1–80 caracteres; solo letras (incluidas tildes y ñ), espacios, `'` y `-`; no pueden quedar vacíos | "Escribe tu nombre solo con letras." |
| `colegioProcedencia` | `trim`; 2–120 caracteres | "Escribe el nombre de tu colegio." |
| `carreraId` | UUID de una carrera activa de la universidad del usuario | "Elige una carrera de la lista." |
| `ciclo` | entero de 1 a 12 | "El ciclo va del 1 al 12." |
| `preferencias.modalidad` | `presencial`, `semipresencial` o `sin_preferencia` | — (selector) |
| `preferencias.sede` | `huamanga`, `otra` o `sin_preferencia` | — (selector) |
| `preferencias.notificaciones` | booleano | — (interruptor) |
| `q` (búsqueda del administrador) | `trim`; 2–100 caracteres | "Escribe al menos 2 letras para buscar." |

**Formato del archivo de casos** (`tests/fixtures/reglas-validacion.json`):

```json
{
  "anioActual": 2026,
  "password": { "validos": ["clave1234", "ñandú2024"], "invalidos": ["corta1", "solotexto", "12345678"] },
  "anioNacimiento": { "validos": [2012, 2008, 1990], "invalidos": [2013, 1925] }
}
```
