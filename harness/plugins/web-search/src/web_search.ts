import type { ExtensionContext, AgentToolUpdateCallback } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { callApiStream, getConfig } from "./api.ts";
import { formatWebSearchResult } from "./format.ts";
import { resolveWebSearchModel, webSearchModelError, errorResult } from "./utils.ts";

export const WebSearchSchema = Type.Object({
    query: Type.String({ description: "The search query or question to answer" }),
});
export type WebSearchInput = Static<typeof WebSearchSchema>;

export async function webSearch(
    _id: string,
    params: WebSearchInput,
    signal: AbortSignal,
    onUpdate: AgentToolUpdateCallback | undefined,
    ctx: ExtensionContext,
) {
    const resolved = resolveWebSearchModel(ctx);
    if (resolved.status !== "ok") return webSearchModelError(ctx, resolved);
    const model = resolved.model;

    onUpdate?.({ content: [{ type: "text", text: `Searching for "${params.query}"...` }], details: {} });

    try {
        const config = getConfig(model);
        const tools = config.kind === "google" ? [{ [config.searchTool!]: {} }] : undefined;
        const result = await callApiStream(ctx, model, {
            contents: [{ role: "user", parts: [{ text: params.query }] }],
            ...(tools ? { tools } : {}),
        }, onUpdate, signal);
        return formatWebSearchResult(result, { modelId: model.id });
    } catch (error) {
        return errorResult(error);
    }
}
