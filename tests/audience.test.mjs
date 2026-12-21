import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInfographic } from "../lib/audience.ts";
import { xPublisher } from "../lib/publishing/x.ts";

const draft = {
  title: "三つのポイント",
  points: [1, 2, 3].map(n => ({ heading: `項目${n}`, detail: "Useful detail." })),
  takeaway: "Start with one thing.",
  caption: "Try this.",
};
const input = { caption: "Example", image: Buffer.from("fake png"), mime: "image/png" };
const credential = { accessToken: "test-token" };

test("validates exactly three complete blocks and limits generated copy", () => {
  assert.deepEqual(parseInfographic(draft), draft);
  assert.equal(parseInfographic({ ...draft, points: [] }), null);
  assert.equal(parseInfographic({ ...draft, points: [null, ...draft.points.slice(1)] }), null);
  assert.equal(parseInfographic({ ...draft, caption: "あ".repeat(200) }).caption.length, 140);
});

test("X adapter uploads media before creating the post", async t => {
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer test-token");
    if (url.endsWith("/media/upload")) {
      assert.deepEqual(JSON.parse(options.body), { media: input.image.toString("base64"), media_category: "tweet_image", media_type: "image/png" });
      return Response.json({ data: { id: "123" } });
    }
    assert.equal(url, "https://api.x.com/2/tweets");
    assert.deepEqual(JSON.parse(options.body), { text: "Example", media: { media_ids: ["123"] } });
    return Response.json({ data: { id: "456" } }, { status: 201 });
  });
  assert.deepEqual(await xPublisher.publish(input, credential), { ok: true, url: "https://x.com/i/web/status/456" });
  assert.equal(mock.mock.callCount(), 2);
});

test("if X upload fails, never sends a post request", async t => {
  const mock = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  const result = await xPublisher.publish(input, credential);
  assert.equal(result.ok, false);
  assert.match(result.error, /Reconnect/);
  assert.equal(mock.mock.callCount(), 1);
});

test("ambiguous create result asks user to check rather than claiming success", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    if (url.endsWith("/media/upload")) return Response.json({ data: { id: "123" } });
    throw new Error("lost response");
  });
  const result = await xPublisher.publish(input, credential);
  assert.equal(result.ok, false);
  assert.match(result.error, /Check your X profile/);
});
