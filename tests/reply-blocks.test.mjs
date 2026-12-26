import assert from "node:assert/strict";
import test from "node:test";
import { replyBlocks } from "../app/build/reply-blocks.ts";

test("project replies group sections, bullet lists and separate paragraphs", () => {
  const response = "What changed\r\n\r\n- Edited the header\n- Added a ⚛ tab\n\n**Checks**\n• Layout review\n\n### Needs attention\n\nTry the preview.";
  assert.deepEqual(replyBlocks(response), [
    { type: "heading", text: "What changed" },
    { type: "bullets", items: ["Edited the header", "Added a ⚛ tab"], start: 1 },
    { type: "heading", text: "Checks" },
    { type: "bullets", items: ["Layout review"], start: 1 },
    { type: "heading", text: "Needs attention" },
    { type: "paragraph", text: "Try the preview." },
  ]);
});

test("earlier suggestions become plain bullets without replacing meaningful icons or inline code", () => {
  const response = "🎨 **1. Colors** — Show the available options.\n\n🖼️ 2. **Gallery** — Keep the ⭐ button and `alt` text.\n\n**My recommendation:** Keep the gallery.";
  assert.deepEqual(replyBlocks(response), [
    { type: "bullets", start: 1, items: ["Colors — Show the available options.", "Gallery — Keep the ⭐ button and `alt` text."] },
    { type: "paragraph", text: "**My recommendation:** Keep the gallery." },
  ]);
});

test("instructions retain order, meaningful numbering, line breaks and literal code", () => {
  const response = "Version 3.5\nUpdated today\n3. Open the menu\n4. Select **Save**\n7. Review your changes\n\n```css\n# heading\n- text\n```";
  assert.deepEqual(replyBlocks(response), [
    { type: "paragraph", text: "Version 3.5\nUpdated today" },
    { type: "steps", start: 3, items: ["Open the menu", "Select **Save**"] },
    { type: "steps", start: 7, items: ["Review your changes"] },
    { type: "code", text: "# heading\n- text" },
  ]);
  assert.deepEqual(replyBlocks("Ready."), [{ type: "paragraph", text: "Ready." }]);
});

test("inline examples and unformatted replies remain intact", () => {
  const inline = "```example```";
  assert.deepEqual(replyBlocks(inline), [{ type: "paragraph", text: inline }]);
  assert.deepEqual(replyBlocks("A shop with **bold** labels and a ⭐."), [
    { type: "paragraph", text: "A shop with **bold** labels and a ⭐." },
  ]);
});
