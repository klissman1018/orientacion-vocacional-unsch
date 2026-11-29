# Sesión de usabilidad · F01 (T166)

**Estado**: ⏳ **Pendiente.** Requiere personas reales; la conduce el equipo del proyecto. Este documento es el protocolo y la plantilla de resultados.

**Mide**:
- **SC-001**: el registro, desde que se toca CREAR MI CUENTA hasta ver el inicio, toma menos de 2 minutos en al menos el 90 % de los participantes.
- **SC-002**: al menos el 90 % completa el registro en su primer intento y sin ayuda.

Con 5 a 8 participantes, el 90 % exige que **todos** lo logren: con 8, 7 de 8 es el 87,5 %. Cualquier fallo es una señal para corregir antes del despliegue, no un número que redondear.

---

## 1. Participantes

| Criterio | Detalle |
|---|---|
| Cantidad | 5 a 8 |
| Perfil | Postulantes de 14 a 18 años de colegios de Ayacucho. Idealmente, mezcla de colegios públicos y privados, de zona urbana y periurbana, y al menos 2 participantes de 14 a 15 años |
| Dispositivo | **Su propio celular** y su propio plan de datos o el wifi que usen siempre. No se presta un celular "de prueba" |
| Exclusiones | Personas del equipo, familiares directos del equipo, quien ya haya usado Ruta Wari |
| Menores de edad | Autorización escrita del padre, madre o tutor **antes** de la sesión (anexo A) y asentimiento del participante al inicio |

**Datos personales**: no se registran nombres, correos, colegios ni fotos de la cara. Cada participante recibe un código (`P01`, `P02`…). La hoja que vincula el código con la autorización firmada se guarda aparte, en papel, y se destruye al cerrar el informe.

**Cuentas**: cada participante crea su cuenta real en el entorno de *staging* (no en producción ni en la PC de desarrollo). Al final se le ofrece eliminar la cuenta en ese momento (US6) y se elimina si lo pide.

## 2. Preparación (el día anterior)

- [ ] El entorno de *staging* responde desde un celular con datos móviles (no solo con el wifi de la oficina).
- [ ] La lista de carreras y los documentos legales vigentes son los de producción.
- [ ] Cronómetro (el del celular del moderador), plantilla impresa o en una tablet y bolígrafo.
- [ ] Una tarjeta con la URL escrita en letra grande y un código QR que lleve a la misma URL.
- [ ] Autorizaciones firmadas de los menores de edad (anexo A).
- [ ] Ensayo completo con una persona del equipo que no haya visto la app (sin contar sus resultados).

**Roles**: un **moderador** (lee el guion, no ayuda) y un **observador** (cronometra y anota). Si solo hay una persona, que cronometre con la grabación de pantalla del propio participante, si este acepta.

## 3. Guion (lo que dice el moderador)

> «Hola, gracias por venir. Estamos probando una aplicación para orientarte sobre qué estudiar. **No te estamos evaluando a ti, evaluamos la aplicación**: si algo es difícil, es culpa de la aplicación, y eso es justo lo que queremos descubrir.
>
> Te voy a pedir que hagas algunas cosas en tu celular. Mientras lo haces, dime en voz alta lo que piensas: qué buscas, qué te confunde, qué esperabas que pasara. Yo no te voy a poder ayudar mientras lo intentas, porque quiero ver cómo te va sin ayuda; al final te respondo todo lo que quieras.
>
> Puedes parar cuando quieras, sin dar explicaciones. No grabamos tu cara ni guardamos tu nombre. ¿Tienes alguna pregunta? ¿Empezamos?»

**Reglas del moderador**:
- No señalar la pantalla ni decir "toca ahí". Si pregunta, devolver la pregunta: «¿Qué crees que pasaría si…?».
- Solo se ayuda si el participante está trabado **más de 60 segundos** o pide ayuda dos veces. Desde ese momento la tarea cuenta como **«con ayuda»** y se anota qué ayuda se dio.
- No corregir errores de escritura ni de contraseña: forman parte de lo que se mide.

## 4. Tareas

Se leen una por una, en voz alta, y se entrega la tarjeta con la URL solo en la tarea 1.

| # | Consigna (textual) | Empieza | Termina (éxito) |
|---|---|---|---|
| T1 | «Entra a esta dirección y créate una cuenta como alguien que está por postular a la universidad.» | Toca CREAR MI CUENTA en la bienvenida | Ve el inicio con el saludo de Wari |
| T2 | «Completa tu perfil con tu nombre, tus apellidos y tu colegio.» | Está en el inicio | Las secciones guardadas muestran "Guardado" y el avance subió |
| T3 | «Ahora cierra tu sesión.» | Está en cualquier pantalla | Llega a "Ingresar" |
| T4 | «Vuelve a entrar a tu cuenta.» | Está en "Ingresar" | Ve su inicio con su nombre |

**Qué cronometrar**: en T1, desde que toca CREAR MI CUENTA hasta que ve el inicio (SC-001). El tiempo de leer la consigna no cuenta. En T2 a T4 basta con anotar si lo logró y cómo.

**Primer intento sin ayuda (SC-002)**: T1 cuenta como lograda al primer intento si llega al inicio **sin ayuda y sin abandonar el formulario** (volver atrás dentro del registro para corregir algo sí vale; recargar la página o empezar de cero, no).

## 5. Qué observar y anotar

- Dónde duda más de 5 segundos (qué pantalla, qué campo).
- Errores de validación que ve (correo, contraseña, año de nacimiento) y si entiende el mensaje sin ayuda.
- Si abre los términos o la política, y si entiende las casillas.
- De 14 a 17 años: si entiende la casilla del tutor y qué hace con el correo del tutor (opcional).
- Si nota la barra de pasos y el botón "Volver".
- Problemas del celular: teclado que tapa el botón, zoom, texto cortado, señal lenta.
- Frases textuales que expliquen una dificultad (sin datos personales).

## 6. Preguntas finales (2 a 3 minutos)

1. Del 1 al 5, ¿qué tan fácil fue crear tu cuenta? (1 = muy difícil, 5 = muy fácil)
2. ¿Hubo algo que no entendiste o que te pareció raro?
3. ¿Qué te pareció Wari, la vicuña?
4. ¿Le recomendarías esta app a un amigo que va a postular? ¿Por qué?
5. ¿Quieres que eliminemos ahora la cuenta que creaste?

---

## 7. Plantilla de resultados

**Fecha**: ____ · **Lugar**: ____ · **Entorno**: *staging* (versión/commit: ____) · **Moderador / observador**: (iniciales) ____

### 7.1 Por participante

| Código | Edad | Celular (marca y gama, sin modelo exacto) | Conexión | T1 tiempo (mm:ss) | T1 primer intento sin ayuda (Sí/No) | T2 | T3 | T4 | Facilidad (1–5) | Dificultades observadas |
|---|---|---|---|---|---|---|---|---|---|---|
| P01 | | | datos / wifi | | | ✅/⚠️ ayuda/❌ | | | | |
| P02 | | | | | | | | | | |
| P03 | | | | | | | | | | |
| P04 | | | | | | | | | | |
| P05 | | | | | | | | | | |
| P06 | | | | | | | | | | |
| P07 | | | | | | | | | | |
| P08 | | | | | | | | | | |

### 7.2 Resumen

| Indicador | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| Participantes con T1 en menos de 2 min | ≥ 90 % (SC-001) | __ de __ (__ %) | |
| Mediana del tiempo de T1 | — | __:__ | |
| T1 al primer intento sin ayuda | ≥ 90 % (SC-002) | __ de __ (__ %) | |
| T2, T3 y T4 sin ayuda | — | __ de __ | |
| Facilidad promedio | — | __ / 5 | |

### 7.3 Dificultades y mejoras propuestas

| # | Dificultad (pantalla y qué pasó) | Participantes | Severidad (alta / media / baja) | Mejora propuesta | ¿Bloquea el despliegue? |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |

**Severidad**: *alta* = impidió terminar o requirió ayuda; *media* = demoró más de 30 s o generó un error; *baja* = comentario o duda breve.

### 7.4 Conclusión

- [ ] SC-001 cumplido
- [ ] SC-002 cumplido
- [ ] Mejoras de severidad alta registradas como tareas antes del despliegue

---

## Anexo A · Autorización del padre, madre o tutor (modelo)

> Yo, ______________________ (DNI ________), autorizo a mi hijo(a) o tutelado(a) a participar en una prueba de uso de la aplicación de orientación vocacional "Ruta Wari" de la Universidad Nacional de San Cristóbal de Huamanga, el día ____, durante unos 30 minutos.
>
> Entiendo que: (1) se probará la aplicación, no a mi hijo(a); (2) no se grabará su rostro ni se registrará su nombre en los resultados, solo un código; (3) creará una cuenta con su correo en un entorno de prueba y podrá pedir que se elimine al terminar; (4) puede retirarse en cualquier momento sin dar explicaciones (Ley N.° 29733 de Protección de Datos Personales).
>
> Firma: __________________ · Fecha: __________ · Teléfono de contacto (opcional): __________
