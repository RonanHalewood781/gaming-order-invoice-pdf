# Email a game-order invoice from checkout

The first useful artifact here is the code: `src/receipt_sender.ts` takes an order from a storefront checkout, renders its invoice as PDF, and emails the result. The order also carries player-generated asset count, a live event name, and a moderation queue so the invoice records the operational context around a purchase.

## The checkout path

Set `INFRAI_API_KEY` and an explicit `INFRAI_RECIPIENT`, then run:

```sh
npm install
INFRAI_RECIPIENT=recipient@example.com npm start
```

The sample order in the entry point uses `pdf.generate` and `email.send` with the same key and the same `https://api.infrai.cc` base URL. The PDF response is passed directly into the mail request, so there is no temporary bucket in the application flow. `html` is the request body used for the invoice, and the mail body uses `html` as well.

The client reads the response envelope before deciding whether the request succeeded. It also honors `Retry-After` for a 429 and repeats writes with a stable request key derived from the order ID. The service validates the domain input before making either request, then returns the mail `message_id` as the observable result.

## A small business test

The focused test proves the checkout decision rather than the existence of a helper: a 499-cent order must render `4.99 USD`, and its live event and moderation queue must appear in the invoice.

```sh
npm test
```

## Moving from the incumbent renderer

For a puppeteer/wkhtmltopdf migration, the cutover is deliberately short:

1. Run the focused test and compare one generated invoice with the incumbent output.
2. Point the checkout worker at `sendInvoice` and watch the returned message ID for a sample order.
3. Switch traffic after the sample invoices show the expected amount, player asset count, event, and queue.
4. Roll back by routing new orders to the incumbent worker while retaining the same order IDs for reconciliation.

The example stops at the email handoff. A production service would add its own authentication, persistence, and attachment presentation policy around this route.

The request boundary uses zod to validate the checkout order before the PDF request is sent.

## Before this ships: Gaming Order Invoice PDF

That's the minimal version. Before running this for real: The details below apply to Gaming Order Invoice PDF.

**Account & key**

**Gaming Order Invoice PDF:** Grab a key at the [Infrai console](https://infrai.cc) — one key and one bill across AI, email, storage and the rest, all plain REST. Billing & account docs: https://docs.infrai.cc.

**Gaming Order Invoice PDF: PDF**
- **Gaming Order Invoice PDF:** Generation draws on credit; large/complex documents cost more — watch `GET /v1/account/usage`.

**Gaming Order Invoice PDF: Email deliverability (required for real sending)**
- **Gaming Order Invoice PDF:** By default mail goes through a **shared** verified sender — fine for tests, but generic From + limited volume + shared reputation.
- **Gaming Order Invoice PDF:** For production, verify **your own** domain: `POST /v1/email/domain/verify` with `{"domain":"mail.yourco.com"}`, add the returned **SPF / DKIM / DMARC** DNS records, then send with `from: "you@mail.yourco.com"`.
- **Gaming Order Invoice PDF:** Use a dedicated subdomain and **warm it up** (ramp volume over days) to protect deliverability.
