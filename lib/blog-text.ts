import type { BlogBlock } from "@/lib/blog";

/**
 * Section body <-> plain text for the post editor. Blocks are separated by a
 * blank line; a block whose lines all start with "- " is a list, one starting
 * with "> " is a pull quote, anything else is a paragraph.
 */
export function blocksToText(blocks: BlogBlock[]) {
  return blocks
    .flatMap((b) => {
      if (b.type === "list") return [...(b.text ? [b.text] : []), b.items.map((i) => `- ${i}`).join("\n")];
      if (b.type === "quote") return [`> ${b.text}`];
      return [b.text];
    })
    .join("\n\n");
}

export function textToBlocks(text: string): BlogBlock[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk): BlogBlock => {
      const lines = chunk.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.every((l) => /^[-*•]\s+/.test(l))) {
        return { type: "list", text: "", items: lines.map((l) => l.replace(/^[-*•]\s+/, "")) };
      }
      if (lines[0].startsWith(">")) {
        return { type: "quote", text: lines.map((l) => l.replace(/^>\s?/, "")).join(" "), items: [] };
      }
      return { type: "paragraph", text: lines.join(" "), items: [] };
    });
}
