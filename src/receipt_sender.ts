import { z } from "zod";

type Order = {
  orderId: string;
  playerEmail: string;
  itemName: string;
  amountCents: number;
  currency: string;
  assetCount: number;
  eventName: string;
  moderationQueue: string;
};

const orderSchema = z.object({
  orderId: z.string().min(1),
  playerEmail: z.string().email(),
  itemName: z.string().min(1),
  amountCents: z.number().int().positive(),
  currency: z.string().min(1),
  assetCount: z.number().int().nonnegative(),
  eventName: z.string().min(1),
  moderationQueue: z.string().min(1)
});

type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  metadata?: unknown;
};

const baseUrl = "https://api.infrai.cc";
const pdfGenerateCapability = "pdf.generate";

function readOrder(value: unknown): Order {
  const parsed = orderSchema.safeParse(value);
  if (!parsed.success) throw new Error("order body failed validation");
  return parsed.data as Order;
}

export function buildInvoiceHtml(order: Order): string {
  return `<h1>Game order invoice</h1><p>Order: ${order.orderId}</p><p>Item: ${order.itemName}</p><p>Total: ${(order.amountCents / 100).toFixed(2)} ${order.currency}</p><p>Player assets: ${order.assetCount}</p><p>Live event: ${order.eventName}</p><p>Moderation queue: ${order.moderationQueue}</p>`;
}

class InfraiClient {
  private readonly key: string;
  constructor(key: string) { this.key = key; }

  async request<T>(path: string, body: Record<string, unknown>, requestId: string): Promise<T> {
    let delay = 250;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${this.key}`, "Content-Type": "application/json", "Idempotency-Key": requestId },
        body: JSON.stringify(body)
      });
      const envelope = await response.json() as Envelope<T>;
      if (!envelope.ok) {
        const message = envelope.error?.message ?? envelope.error?.code ?? "Infrai request rejected";
        if (response.status === 429 && attempt < 2) {
          const retryAfter = Number(response.headers.get("Retry-After"));
          await new Promise((resolve) => setTimeout(resolve, Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delay));
          delay *= 2;
          continue;
        }
        throw new Error(message);
      }
      return envelope.data as T;
    }
    throw new Error("request retry limit reached");
  }
}

export async function sendInvoice(orderInput: unknown): Promise<{ messageId: string }> {
  const order = readOrder(orderInput);
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  const client = new InfraiClient(key);
  const pdf = await client.request<{ url?: string }>("/v1/pdf/generate", { html: buildInvoiceHtml(order), page_size: "A4", orientation: "portrait", store: true }, `invoice-pdf-${order.orderId}`);
  if (!pdf.url) throw new Error("generated PDF was not returned");
  const mail = await client.request<{ message_id: string }>("/v1/email/send", { to: order.playerEmail, subject: `Invoice ${order.orderId}`, html: `<p>Your invoice is attached for order ${order.orderId}.</p><p>${pdf.url}</p>` }, `invoice-email-${order.orderId}`);
  return { messageId: mail.message_id };
}

if (process.argv[1]?.endsWith("receipt_sender.ts")) {
  const recipient = process.env.INFRAI_RECIPIENT;
  if (!recipient) throw new Error("INFRAI_RECIPIENT is required for the sample entry point");
  const sample: Order = { orderId: "order-1042", playerEmail: recipient, itemName: "Dragon skin", amountCents: 1299, currency: "USD", assetCount: 3, eventName: "Spring Arena", moderationQueue: "queue-7" };
  sendInvoice(sample).then((result) => console.log(`Invoice emailed: ${result.messageId}`)).catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
}
