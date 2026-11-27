import test from "node:test";
import assert from "node:assert/strict";
import { buildInvoiceHtml } from "./receipt_sender.ts";

test("invoice shows the checkout total and game context", () => {
  const html = buildInvoiceHtml({ orderId: "o-1", playerEmail: "p@example.com", itemName: "Starter pack", amountCents: 499, currency: "USD", assetCount: 2, eventName: "Launch night", moderationQueue: "queue-1" });
  assert.match(html, /4\.99 USD/);
  assert.match(html, /Launch night/);
  assert.match(html, /queue-1/);
});
