/** The short messages at the bottom: the page's, and a dialog's while one is open. */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { createElement } from "react";
import { type Interface, openInterface } from "./interface-page.ts";

let page: Interface;
before(async () => {
  page = await openInterface();
});
after(() => page?.close());

describe("the page's messages", () => {
  it("keep their place while a dialog is open, empty, and get what is still there once it has closed", async () => {
    const { toast, dismissToast, currentToasts, openDialog } = await page.load<typeof import("../web/src/toast.ts")>("toast.ts");
    const { Toasts } = await page.load<typeof import("../web/src/components/toasts.tsx")>("components/toasts.tsx");
    const region = () => page.draw(createElement(Toasts)).html;
    const empty = region();
    assert.match(empty, /role="status"/);

    const close = openDialog("rename");
    toast("Renamed", "danger");
    assert.equal(region(), empty, "there, with nothing in it");
    const closeTop = openDialog("confirm");
    closeTop();
    assert.equal(region(), empty, "a dialog is still open");
    close();
    assert.match(region(), /Renamed/);
    for (const { id } of currentToasts()) dismissToast(id);
    assert.equal(region(), empty);
  });

  it("can be taken back by who said them, when they are true no more", async () => {
    const { toast, currentToasts } = await page.load<typeof import("../web/src/toast.ts")>("toast.ts");
    const takeBack = toast("Not saved yet", "danger");
    const other = toast("Another error", "danger");
    takeBack();
    takeBack();
    assert.deepEqual(currentToasts().map(({ message }) => message), ["Another error"]);
    other();
  });
});
