/**
 * Line wrapping for canvas text, independent of the canvas so it can be tested.
 * Latin words stay whole; CJK breaks between characters, following the basic
 * Japanese line-break rules (kinsoku): closing punctuation, small kana and the
 * long-vowel mark never start a line, and opening brackets never end one.
 */

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}　-〿＀-￯]/u;
const NO_START = new Set(Array.from("、。，．,.・：；:;？！?!ー〜～…‥」』）】〉》〕｝］)]}%％ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々ゝゞヽヾ"));
const NO_END = new Set(Array.from("「『（【〈《〔｛［([{"));

/** Pieces that may not be split: a Latin word, one CJK character, or a run of spaces. */
function units(text: string) {
  const out: string[] = [];
  for (const ch of Array.from(text)) {
    const last = out[out.length - 1];
    const space = /\s/.test(ch);
    if (last !== undefined && !CJK.test(ch) && !CJK.test(last.slice(-1)) && /\s/.test(last) === space && !NO_END.has(last.slice(-1))) {
      out[out.length - 1] = last + ch;
    } else out.push(ch);
  }
  return out;
}

/** Units glued so that no line starts or ends with a forbidden character. */
function groups(text: string) {
  const out: string[] = [];
  let glueNext = false;
  for (const unit of units(text)) {
    const first = Array.from(unit)[0];
    if (out.length && (glueNext || NO_START.has(first)) && !/\s/.test(unit)) out[out.length - 1] += unit;
    else out.push(unit);
    glueNext = NO_END.has(Array.from(unit).at(-1) ?? "");
  }
  return out;
}

/** Wraps `text` into lines no wider than `width`, adding "…" if it needs more than `maxLines`. */
export function wrapText(text: string, measure: (s: string) => number, width: number, maxLines = Infinity) {
  const lines: string[] = [];
  let current = "";
  for (const group of groups(text.trim().replace(/\s+/g, " "))) {
    if (measure(current + group) <= width) { current += group; continue; }
    if (current.trim()) lines.push(current.trim());
    current = "";
    if (/\s/.test(group)) continue;
    // A single word wider than the line: split it by character.
    for (const ch of Array.from(group)) {
      if (current && measure(current + ch) > width) { lines.push(current); current = ""; }
      current += ch;
    }
  }
  if (current.trim()) lines.push(current.trim());
  if (lines.length <= maxLines) return lines;
  let tail = lines[maxLines - 1];
  while (tail && measure(tail + "…") > width) tail = Array.from(tail).slice(0, -1).join("");
  return [...lines.slice(0, maxLines - 1), tail.replace(/[\s、。，．,.・]+$/u, "") + "…"];
}
