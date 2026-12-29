import assert from "node:assert/strict";

// Isolate browser dictation and audio capture, including Chrome's audio track path.
export async function mockDictation(page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: {
      async getUserMedia() { return new MediaStream(); },
      async enumerateDevices() { return []; },
      addEventListener() {}, removeEventListener() {},
    } });
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() {
        window.dictation = this;
        this.onstart?.();
      }
      words(final, pending) {
        const results = [];
        if (final) results.push({ 0: { transcript: final }, isFinal: true });
        if (pending) results.push({ 0: { transcript: pending }, isFinal: false });
        this.onresult?.({ results });
      }
      stop() { this.stops = (this.stops || 0) + 1; }
      abort() {}
    };
  });
}

export async function dictateAndSend(page, form, input, send, requests, command) {
  const count = requests.length;
  const mic = form.locator(".mic-button");
  const discard = form.locator(".mic-record-discard");
  const keep = form.locator(".mic-record-use");
  const waitFor = state => form.locator('.mic-recorder[data-activity="' + state + '"]').waitFor();
  const project = (await input.getAttribute("id")) === "project-message";
  const start = async () => {
    const before = await send.boundingBox();
    await mic.click();
    await waitFor("listening");
    if (project) {
      assert(await form.locator(".project-recording-strip").isVisible());
      assert.deepEqual(await send.boundingBox(), before);
    }
    assert(await send.isEnabled());
  };
  const speak = async (final, pending) => {
    await page.evaluate(parts => window.dictation.words(...parts), [final, pending]);
    await page.waitForFunction(({ id, last }) => {
      const field = document.getElementById(id);
      return field.readOnly && field.value.endsWith(last);
    }, { id: await input.getAttribute("id"), last: pending || final });
  };
  const finish = () => page.evaluate(() => window.dictation.onend?.());

  await input.fill("Keep my text.");
  await start();
  await speak("", "Preview the products ".repeat(35).trim());
  assert(await input.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 2));
  for (const control of [discard, keep, send]) {
    assert(await control.evaluate(el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return x >= 0 && x + width <= innerWidth + 1 && el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }));
  }
  await discard.click();
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Keep my text.");
  await start();
  await speak("Change the", "footer");
  await speak("Change the", "header");
  assert.equal(await input.inputValue(), "Keep my text. Change the header");
  await send.click();
  await waitFor("finishing");
  assert(await send.isDisabled());
  await page.evaluate(() => { window.oldVoice = window.dictation; });
  await discard.click();
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Keep my text.");

  await start();
  await page.evaluate(() => { window.oldVoice.words("Ignore this."); window.oldVoice.onend?.(); });
  await send.click();
  await finish();
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Keep my text.");
  assert.equal(requests.length, count);

  await start();
  await speak("Change", "the title");
  await send.click();
  await page.evaluate(() => window.dictation.onerror({ error: "network" }));
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Keep my text. Change the title");
  assert(await input.isEditable());
  assert.equal(requests.length, count);

  await input.fill("");
  await start();
  await speak("Change", "the photo");
  await send.click();
  await page.evaluate(() => {
    window.dictation.words("Change");
    window.dictation.onend();
  });
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Change the photo");
  assert.equal(requests.length, count);

  await input.fill("");
  await start();
  await speak("Leave this editable.");
  await mic.click();
  await finish();
  await waitFor("review");
  assert(await send.isEnabled());
  await keep.click();
  await waitFor("idle");
  assert.equal(await input.inputValue(), "Leave this editable.");
  assert(await input.isEditable());
  assert.equal(requests.length, count);

  await input.fill("");
  await start();
  await speak("Change the", "photo");
  await send.click();
  await waitFor("idle"); // No final event. Keep the unfinished words on timeout.
  await form.locator(".mic-status").filter({ hasText: /timed out/ }).waitFor();
  assert.equal(await input.inputValue(), "Change the photo");
  assert.equal(requests.length, count);

  // Restart twice, then send while listening. The live, saved and submitted
  // versions must all have exactly the same spacing.
  await input.fill("First line.\n\n");
  let expected = "First line.\n\n";
  for (const phrase of ["Change", "the product", "photo"]) {
    await start();
    await speak(phrase);
    expected += (expected.endsWith("\n") ? "" : " ") + phrase;
    assert.equal(await input.inputValue(), expected);
    await keep.click();
    await finish();
    await waitFor("idle");
    assert.equal(await input.inputValue(), expected);
    assert.equal(requests.length, count);
  }

  const split = command.indexOf(" ");
  const tail = command.slice(split + 1);
  await input.fill("");
  await start();
  await speak(command.slice(0, split));
  await keep.click();
  await finish();
  await waitFor("idle");
  await start();
  await speak("", tail.slice(0, -5));
  assert.equal(await input.inputValue(), command.slice(0, -5));
  await send.click();
  await send.evaluate(button => button.form.requestSubmit());
  await waitFor("finishing");
  assert.equal(await page.evaluate(() => window.dictation.stops), 1);
  assert.equal(requests.length, count);
  await page.evaluate(text => {
    window.dictation.words(text);
    window.dictation.onend?.();
    window.dictation.onend?.();
  }, tail);
}
