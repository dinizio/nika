import type { AgentToolResult, ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Text } from "@earendil-works/pi-tui";
import { webSearch, WebSearchSchema } from "./web_search.ts";

export default function (pi: ExtensionAPI): void {
    pi.registerTool({
        name: "web_search",
        label: "Web Search",
        description: "Search the web with the current model's native search provider and return cited sources.",
        parameters: WebSearchSchema,
        execute: (id, params, signal = new AbortController().signal, onUpdate, ctx): Promise<AgentToolResult<any>> =>
            webSearch(id, params, signal, onUpdate, ctx),
        renderCall(args, theme) {
            return new Text(
                `${theme.fg("toolTitle", theme.bold("web_search"))} ${theme.fg("accent", args.query || "…")}`,
                0,
                0,
            );
        },
        renderResult(result, { expanded }, theme) {
            const output = result.content
                .filter((part) => part.type === "text")
                .map((part) => part.text)
                .join("\n");
            const isError = Boolean(result.details?.error);
            if (!expanded && !isError) return new Text("", 0, 0);
            return new Text(theme.fg(isError ? "error" : "toolOutput", output), 0, 0);
        },
    });
}
