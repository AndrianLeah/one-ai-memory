/** The starter notes of a memory in Spanish, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const es: Starter = {
  answerLanguage: "español",
  defaultRules: ["Responde en español. Por qué: es mi lengua de trabajo.", "No guardes datos sensibles en la memoria.", "Antes de proponer código, lee las reglas del proyecto."],
  emptyRule: "- …  Cuándo: … Por qué: …",
  context: `# Sobre mí

- Nombre: {name}
- Trabajo: {work}
- Idioma de las respuestas: {answerLanguage}

## Reglas globales

Valen para cada asistente y cada conversación. Una regla por línea: qué hacer, cuándo se aplica (si no vale en todas partes), por qué.

{rules}

## Proyectos activos

- Ninguno todavía. Cada proyecto tiene su propio archivo en \`proyectos/\`.

## Mapa de la memoria

| Qué | Dónde |
|---|---|
| Quién soy, reglas globales | \`context.md\` (solo yo lo edito) |
| Objetivo, reglas, decisiones, estado y próximos pasos de un proyecto | \`proyectos/<nombre>.md\` (plantilla: \`proyectos/_plantilla.md\`) |
| Lecciones técnicas reutilizables (problema, causa, solución) | \`lecciones.md\`, con memory_append |
| Reglas globales propuestas, a la espera de mi aprobación | \`propuestas.md\`, con memory_append |
| Notas de las sesiones | \`diario/AAAA-MM.md\`, con memory_append |
| Reglas de código (build, tests, convenciones) | \`AGENTS.md\` en el repositorio del proyecto, no aquí |

Cada dato vive en un solo lugar: si ya está, actualízalo en vez de repetirlo.
`,
  proposals: `# Propuestas de reglas

Los asistentes no pueden cambiar \`context.md\`: cuando hay que añadir, cambiar o quitar una regla o una línea, lo proponen aquí con memory_append, una propuesta por cambio. Yo las apruebo o las descarto desde la página Propuestas de One AI Memory.

Formato de cada propuesta:

- Regla: el texto nuevo (para añadir o cambiar)
- Sustituye: la línea actual, copiada tal cual (para cambiarla); o Quitar: la línea que se retira
- Dónde: \`context.md\` o el archivo del proyecto
- Sección: el encabezado bajo el que va (por ejemplo, un grupo de las reglas globales)
- Cuándo: …
- Por qué: …

Una regla es una línea: con Cuándo y Por qué, como máximo 600 caracteres. Divide una más larga en varias propuestas.
`,
  lessons: `# Lecciones

Cosas aprendidas trabajando que pueden ayudar en otros proyectos. Se añaden con memory_append; cada una es breve.

Formato de cada lección:

- Problema: qué pasó
- Contexto: herramienta, versión, condiciones
- Solución: qué hacer la próxima vez
- Prueba: enlace, comando con su salida o commit (si falta, escribe «por comprobar»)
`,
  projectTemplate: `# Nombre del proyecto

Una línea: qué es, para quién y en qué punto está.

## Estado

En qué punto están las cosas (se actualiza al final de cada sesión).

## Próximos pasos

- [ ] …

## Objetivo

Qué debe hacer y para quién.

## Reglas del proyecto

Valen solo al trabajar en este proyecto. Una regla por línea: qué hacer, cuándo se aplica, por qué.

- …  Cuándo: … Por qué: …

## Tecnologías

- …

## Decisiones

- AAAA-MM-DD: qué se decidió y por qué. Cuando una decisión sustituye a otra anterior, dilo en vez de borrar la antigua.
`,
};
