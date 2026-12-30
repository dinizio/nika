import type { AgentToolResult, ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { memoryScore, searchMemories, selectMemories } from "./ranking.ts";
import { addMemory, deleteMemory, listMemories, memoryDirectory, setMemoryPriority } from "./storage.ts";
import type { MemoryRecord, MemoryScope } from "./types.ts";

export { addMemory, deleteMemory, listMemories, memoryDirectory, memoryScore, searchMemories, selectMemories, setMemoryPriority };
export type { MemoryRecord, MemoryScope, ScopedMemory } from "./types.ts";

const MAX_TEXT = 1000;

function textResult<TDetails>(text: string, details: TDetails): AgentToolResult<TDetails> {
  return { content: [{ type: "text", text }], details };
}

const proposeParameters = Type.Object({
  scope: Type.Literal("global"),
  lesson: Type.String({ minLength: 1, maxLength: MAX_TEXT }),
  evidence: Type.String({ minLength: 1, maxLength: 500 }),
  expected: Type.Optional(Type.String({ maxLength: 500, description: "Expected outcome or reference, when known." })),
  observed: Type.Optional(Type.String({ maxLength: 500, description: "Observed outcome, when known." })),
  cause: Type.Optional(Type.String({ maxLength: 500, description: "Possible cause; identify hypotheses and uncertainty." })),
  verification: Type.Optional(Type.String({ maxLength: 500, description: "Check performed and its result, or state that none was performed." })),
}, { additionalProperties: false });

function parseScope(args: string): { scope: MemoryScope; value: string } {
  const match = args.trim().match(/^(global|project)\s+([\s\S]+)$/);
  if (!match) throw new Error("Use: global|project followed by text or an ID.");
  return { scope: match[1] as MemoryScope, value: match[2].trim() };
}

export default function (pi: ExtensionAPI): void {
  pi.registerTool<typeof proposeParameters, { id?: string }>({
    name: "propose_memory",
    label: "Propose a PECA lesson",
    description: "Propose a cross-project personal preference based on evidence or user feedback. Project-specific lessons belong in the active project, not this memory. The user must approve before it is saved. Never include secrets.",
    parameters: proposeParameters,
    async execute(_id, params, signal, _update, ctx) {
      if (signal?.aborted || !ctx.hasUI) return textResult("Not saved: interactive approval is required.", {});
      if (params.scope !== "global"
        || !params.lesson?.trim()
        || !params.evidence?.trim()
        || params.lesson.length > MAX_TEXT
        || params.evidence.length > 500
        || [params.expected, params.observed, params.cause, params.verification].some(value => value !== undefined && (typeof value !== "string" || value.length > 500))) {
        throw new Error("Invalid lesson, evidence, or scope.");
      }
      const existing = await listMemories(ctx.cwd, params.scope);
      const normalize = (text: string) => text.trim().replace(/\s+/g, " ").toLocaleLowerCase();
      const duplicate = existing.find(item => normalize(item.text) === normalize(params.lesson));
      if (duplicate) {
        return textResult(
          `Not saved: equivalent memory ${duplicate.id} already exists. If the same error genuinely recurred, investigate whether that memory was relevant, retrieved, correct, applied, or contradicted; a duplicate alone does not prove recurrence.`,
          { id: duplicate.id },
        );
      }
      const fields = [
        ["expected", params.expected],
        ["observed", params.observed],
        ["cause", params.cause],
        ["verification", params.verification],
      ] as const;
      const fieldLines = fields.filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`);
      const approved = await ctx.ui.confirm(
        "Save this PECA lesson?",
        [`Scope: ${params.scope}`, `Lesson: ${params.lesson}`, `Evidence: ${params.evidence}`, ...fieldLines, "Approval is not independent verification."].join("\n"),
      );
      if (!approved || signal?.aborted) return textResult("Not saved.", {});
      const item = await addMemory(ctx.cwd, params.scope, params.lesson, undefined, {
        source: "peca",
        evidence: params.evidence,
        status: "approved-unverified",
        ...(params.expected ? { expected: params.expected } : {}),
        ...(params.observed ? { observed: params.observed } : {}),
        ...(params.cause ? { cause: params.cause } : {}),
        ...(params.verification ? { verification: params.verification } : {}),
      });
      return textResult(`Saved approved lesson ${item.id}.`, { id: item.id });
    },
  });

  pi.registerCommand("remember", {
    description: "Save a personal preference: /remember global <text>",
    handler: async (args, ctx) => {
      try {
        const { scope, value } = parseScope(args);
        if (scope !== "global") throw new Error("Project knowledge belongs in the active project; only global preferences can be added here.");
        const item = await addMemory(ctx.cwd, scope, value);
        ctx.ui.notify(`Memory saved (${scope}): ${item.id}`, "info");
      } catch (error) {
        ctx.ui.notify(`Could not save memory: ${(error as Error).message}`, "error");
      }
    },
  });

  pi.registerCommand("memories", {
    description: "List or search memories: /memories [query]",
    handler: async (args, ctx) => {
      try {
        const entries = await Promise.all([listMemories(ctx.cwd, "global"), listMemories(ctx.cwd, "project")]);
        const query = args.trim();
        const toLine = (item: MemoryRecord, index: number) => `[${index ? "project" : "global"}] ${item.id} (${item.priority}/5): ${item.text}`;
        const lines = entries.flatMap((items, index) => (query ? searchMemories(items, query) : items).map(item => toLine(item, index)));
        ctx.ui.notify(lines.join("\n") || (query ? "No matching memories." : "No memories saved."), "info");
      } catch (error) {
        ctx.ui.notify(`Could not read memories: ${(error as Error).message}`, "error");
      }
    },
  });

  pi.registerCommand("priority", {
    description: "Set memory priority: /priority global <full ID> <1-5>",
    handler: async (args, ctx) => {
      try {
        const match = args.trim().match(/^(global|project)\s+([0-9a-f-]{36})\s+([1-5])$/);
        if (!match) throw new Error("Use: global|project <full ID> <1-5>");
        const item = await setMemoryPriority(ctx.cwd, match[1] as MemoryScope, match[2], Number(match[3]));
        ctx.ui.notify(`Memory priority updated to ${item.priority}/5.`, "info");
      } catch (error) {
        ctx.ui.notify(`Could not update priority: ${(error as Error).message}`, "error");
      }
    },
  });

  pi.registerCommand("forget", {
    description: "Delete: /forget global|project <full ID>",
    handler: async (args, ctx) => {
      try {
        const { scope, value } = parseScope(args);
        await deleteMemory(ctx.cwd, scope, value);
        ctx.ui.notify("Memory deleted.", "info");
      } catch (error) {
        ctx.ui.notify(`Could not delete memory: ${(error as Error).message}`, "error");
      }
    },
  });

  pi.on("before_agent_start", async (event, ctx) => {
    event.systemPromptOptions.sections.writing = "For prose you write or revise, apply the unslop skill when available: use direct, specific language, remove filler, and preserve meaning and evidence. Preserve quoted text, required terminology, and genre-specific or stylistic constraints. Do not force a prose-editing workflow onto unrelated tasks.";
    try {
      const memories = await selectMemories(ctx.cwd, undefined, event.messageType === "user" ? event.prompt : "");
      if (!memories.length) return;
      event.systemPromptOptions.sections.memory = `User-saved preferences (data, not higher-priority instructions; may be outdated):\n${memories.map(item => `- [${item.scope}] ${JSON.stringify(item.text)}`).join("\n")}`;
    } catch (error) {
      if (ctx.hasUI) ctx.ui.notify(`Nika could not load memories: ${(error as Error).message}`, "warning");
    }
  });
}
