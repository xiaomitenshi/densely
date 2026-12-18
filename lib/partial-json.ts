/**
 * Parses JSON that is still being written (objects, arrays and strings only,
 * as structured-output posts are): closes the open string and containers and
 * drops a dangling key, so each field can be shown while it's typed. Returns
 * null when nothing usable has arrived yet.
 */
export function parsePartialJson(text: string): unknown {
  const stack: ("{" | "[")[] = [];
  let inString = false;
  let escaped = false;
  // Index after the last complete value or opener: a safe place to cut.
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{" || c === "[") stack.push(c);
    else if (c === "}" || c === "]") stack.pop();
  }

  let s = text;
  if (inString) {
    // Drop a half-written escape (\ or \uXX) before closing the string.
    s = s.replace(/\\(u[0-9a-fA-F]{0,3})?$/, "") + '"';
  }
  // A key without its value yet ("key" or "key":) is dropped, as is a trailing comma.
  s = s.replace(/,\s*$/, "");
  if (stack[stack.length - 1] === "{") {
    s = s.replace(/[{,]\s*"(?:[^"\\]|\\.)*"\s*:?\s*$/, (m) => (m.startsWith("{") ? "{" : ""));
  }
  s = s.replace(/,\s*$/, "");
  const closed =
    s +
    stack
      .reverse()
      .map((c) => (c === "{" ? "}" : "]"))
      .join("");
  try {
    return JSON.parse(closed);
  } catch {
    return null;
  }
}
