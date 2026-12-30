const regexCache = new Map<string, RegExp>();

export function globToRegExp(glob: string): RegExp {
  const cached = regexCache.get(glob);
  if (cached) return cached;
  const normalized = glob.replaceAll("\\", "/").replace(/^\.\//, "").replace(/^\/+/, "");
  if (!normalized || normalized.includes("..")) throw new Error(`Invalid glob: ${glob}`);
  let pattern = "";
  for (let i = 0; i < normalized.length; i++) {
    const char = normalized[i];
    if (char === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          pattern += "(?:.*/)?";
          i += 2;
        } else {
          pattern += ".*";
          i++;
        }
      } else {
        pattern += "[^/]*";
      }
    } else if (char === "?") {
      pattern += "[^/]";
    } else if (char === "[") {
      const end = normalized.indexOf("]", i + 1);
      if (end === -1) throw new Error(`Invalid glob: ${glob}`);
      const body = normalized.slice(i + 1, end);
      if (!/^[a-zA-Z0-9_-]+$/.test(body) && !/^[a-zA-Z0-9]*-[a-zA-Z0-9]*$/.test(body)) throw new Error(`Invalid glob: ${glob}`);
      pattern += `[${body}]`;
      i = end;
    } else {
      pattern += char.replace(/[.+^${}()|\\]/g, "\\$&");
    }
  }
  const regex = new RegExp(`^${pattern}$`);
  regexCache.set(glob, regex);
  return regex;
}
