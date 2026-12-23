/** The tools' and prompts' input schemas, built once when the Worker starts. */

import { z } from "zod";
import { MAX_FILE_BYTES } from "../guard.ts";

const pathField = z
  .string()
  .min(1)
  .max(200)
  .describe('File path inside the memory, as memory_context and memory_search show it, e.g. "context.md". ".md" is added when missing.');
const versionField = z
  .string()
  .regex(/^[0-9a-f]{40,64}$/, "A version is the 40-character hex value returned by memory_read.")
  .describe("The version returned by memory_read for this file.");
const allowSensitiveField = z
  .boolean()
  .optional()
  .describe(
    "Leave unset. Set to true only after you told the user that sensitive data was detected and why it is risky, and the user explicitly asked to save it anyway. The override is recorded in the commit.",
  );
const reasonField = z
  .string()
  .min(3)
  .max(200)
  .describe("One short line explaining the change; it becomes the commit message.");

/**
 * The tools' input schemas: one set for every memory, whatever its language, built when the
 * Worker starts and reused by every request. Building them on each request took about a fifth
 * of a request's CPU in a fresh isolate, where code still runs in V8's interpreter; a set per
 * language's folder made the start slower for nothing. So no description names a folder of
 * one language: the examples in the memory's own words are in the tools' descriptions.
 */
export const SCHEMAS = {
  context: z.object({
    project: z.string().max(200).optional().describe('A project to load as well: its file or its title, e.g. "String Tuner".'),
  }),
  search: z.object({
    query: z.string().min(2).max(300).describe("Words to look for."),
    folder: z.string().max(200).optional().describe("Only search inside this folder, one of those memory_context lists."),
    limit: z.number().int().min(1).max(25).optional().describe("Maximum results (default 10)."),
  }),
  read: z.object({ path: pathField }),
  history: z.object({
    path: pathField.optional(),
    limit: z.number().int().min(1).max(30).optional().describe("How many changes (default 10)."),
  }),
  write: z.object({
    path: pathField,
    content: z.string().max(MAX_FILE_BYTES).describe("The complete new Markdown content of the file."),
    reason: reasonField,
    version: versionField.optional().describe("Required when the file already exists: the version from memory_read."),
    allow_sensitive: allowSensitiveField,
  }),
  edit: z.object({
    path: pathField,
    old_text: z.string().min(1).max(50_000).describe("The exact text to replace, as memory_read returned it. It must appear once in the file."),
    new_text: z.string().max(50_000).describe("The text to put in its place; empty deletes it."),
    reason: reasonField,
    version: versionField.optional().describe("Optional: the version from memory_read, to refuse the edit if the file changed since."),
    allow_sensitive: allowSensitiveField,
  }),
  append: z.object({
    path: pathField,
    text: z.string().min(1).max(50_000).describe("Markdown text to add."),
    reason: reasonField,
    title: z
      .string()
      .max(100)
      .optional()
      .describe('A few words naming the entry ("npm fails in PowerShell"), put first in its heading: give one for lessons and other notebooks.'),
    dated: z.boolean().optional().describe('Add a "### <title> · <date> · <connection>" heading before the text (default true).'),
    allow_sensitive: allowSensitiveField,
  }),
  remove: z.object({ path: pathField, version: versionField, reason: reasonField }),
};

/** The prompts' arguments. */
export const PROMPT_ARGS = {
  wrapUp: { project: z.string().max(200).optional().describe("The project worked on, if not obvious from the conversation.") },
  startProject: {
    name: z.string().min(1).max(100).describe("The project's name."),
    summary: z.string().max(200).optional().describe("One line: what it is and for whom."),
  },
};
