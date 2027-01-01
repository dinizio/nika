import type { ExtensionContext, AgentToolResult } from "@earendil-works/pi-coding-agent";
import type { Api, Model } from "@earendil-works/pi-ai";
import { getProviderKind } from "./api.ts";

type WebSearchModelResolution =
    | { status: "ok"; model: Model<Api> }
    | { status: "missing_model" }
    | { status: "unsupported_model"; model: Model<Api> };

export function resolveWebSearchModel(ctx: ExtensionContext): WebSearchModelResolution {
    if (!ctx.model) return { status: "missing_model" };
    return getProviderKind(ctx.model) === "unsupported"
        ? { status: "unsupported_model", model: ctx.model }
        : { status: "ok", model: ctx.model };
}

export function webSearchModelError(_ctx: ExtensionContext, resolution: Exclude<WebSearchModelResolution, { status: "ok" }>): AgentToolResult<any> {
    if (resolution.status === "missing_model") {
        return {
            content: [{ type: "text", text: "Failed: No model selected for web search." }],
            details: { error: "missing_model" },
        };
    }

    return {
        content: [{
            type: "text",
            text: `Failed: ${resolution.model.id} (${resolution.model.provider}/${resolution.model.api}) has no native web search. Select a search-capable current model in Pi.`,
        }],
        details: {
            error: "unsupported_model",
            currentModel: `${resolution.model.id} (${resolution.model.provider}/${resolution.model.api})`,
            api: resolution.model.api,
        },
    };
}

export function errorResult(error: unknown): AgentToolResult<any> {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: `Error: ${message}` }], details: { error: true } };
}
