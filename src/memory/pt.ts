/** The starter notes of a memory in Brazilian Portuguese, with the words of src/layouts.ts. */

import type { Starter } from "../templates.ts";

export const pt: Starter = {
  answerLanguage: "português",
  defaultRules: ["Responda em português. Por quê: é a minha língua de trabalho.", "Não guarde dados sensíveis na memória.", "Antes de propor código, leia as regras do projeto."],
  emptyRule: "- …  Quando: … Por quê: …",
  context: `# Sobre mim

- Nome: {name}
- Trabalho: {work}
- Idioma das respostas: {answerLanguage}

## Regras globais

Valem para todo assistente e toda conversa. Uma regra por linha: o que fazer, quando se aplica (se não vale em todo lugar), por quê.

{rules}

## Projetos ativos

- Nenhum ainda. Cada projeto tem o seu próprio arquivo em \`projetos/\`.

## Mapa da memória

| O quê | Onde |
|---|---|
| Quem sou eu, regras globais | \`context.md\` (só eu edito) |
| Objetivo, regras, decisões, situação e próximos passos de um projeto | \`projetos/<nome>.md\` (modelo: \`projetos/_modelo.md\`) |
| Lições técnicas reutilizáveis (problema, causa, correção) | \`lições.md\`, com memory_append |
| Regras globais propostas, esperando a minha aprovação | \`propostas.md\`, com memory_append |
| Notas das sessões | \`diário/AAAA-MM.md\`, com memory_append |
| Regras de código (build, testes, convenções) | \`AGENTS.md\` no repositório do projeto, não aqui |

Cada informação fica em um só lugar: se já estiver lá, atualize em vez de repetir.
`,
  proposals: `# Propostas de regras

Os assistentes não podem alterar o \`context.md\`: quando uma regra ou uma linha precisa ser adicionada, alterada ou removida, eles propõem aqui com memory_append, uma proposta por mudança. Eu aprovo ou descarto na página Propostas do One AI Memory.

Formato de cada proposta:

- Regra: o texto novo (para adicionar ou alterar)
- Substitui: a linha atual, copiada exatamente (para alterá-la); ou Remover: a linha a tirar
- Onde: \`context.md\` ou o arquivo do projeto
- Seção: o título sob o qual ela entra (por exemplo, um grupo das regras globais)
- Quando: …
- Por quê: …

Uma regra é uma linha: com Quando e Por quê, no máximo 600 caracteres. Divida uma regra mais longa em várias propostas.
`,
  lessons: `# Lições

Coisas aprendidas trabalhando que podem ajudar em outros projetos. São adicionadas com memory_append; cada uma é curta.

Formato de cada lição:

- Problema: o que aconteceu
- Contexto: ferramenta, versão, condições
- Correção: o que fazer da próxima vez
- Prova: link, comando com a sua saída ou commit (se faltar, escreva “a verificar”)
`,
  projectTemplate: `# Nome do projeto

Uma linha: o que é, para quem e em que ponto está.

## Situação

Em que ponto as coisas estão (atualizada ao fim de cada sessão).

## Próximos passos

- [ ] …

## Objetivo

O que ele deve fazer e para quem.

## Regras do projeto

Valem só ao trabalhar neste projeto. Uma regra por linha: o que fazer, quando se aplica, por quê.

- …  Quando: … Por quê: …

## Tecnologias

- …

## Decisões

- AAAA-MM-DD: o que foi decidido e por quê. Quando uma decisão substitui outra anterior, diga isso em vez de apagar a antiga.
`,
};
