import type { EmailAdapter, SendEmailOptions } from "payload";
import { Resend } from "resend";

type Address = { name: string; address: string };

export function parseFrom(value: string | undefined): Address {
  const raw = (value ?? "").trim();
  const match = raw.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].trim() || "Pasto Hair", address: match[2].trim() };
  return { name: "Pasto Hair", address: raw };
}

function addressList(value: SendEmailOptions["to"]): string[] {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  return items
    .map((item) => (typeof item === "string" ? item : item.address))
    .flatMap((item) => item.split(","))
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatFrom(from: SendEmailOptions["from"], fallback: Address): string {
  if (!from) return `${fallback.name} <${fallback.address}>`;
  if (typeof from === "string") return from;
  return from.name ? `${from.name} <${from.address}>` : from.address;
}

// Sends Payload's own mail (password resets) through the same Resend sender the booking emails use.
export const resendEmailAdapter: EmailAdapter = ({ payload }) => {
  const sender = parseFrom(process.env.EMAIL_FROM);
  return {
    name: "resend",
    defaultFromAddress: sender.address,
    defaultFromName: sender.name,
    async sendEmail(message) {
      const apiKey = process.env.RESEND_API_KEY;
      const to = addressList(message.to);
      if (!apiKey || !sender.address) {
        payload.logger.warn({ msg: "Email not sent: RESEND_API_KEY or EMAIL_FROM is missing", subject: message.subject });
        return;
      }
      const { error } = await new Resend(apiKey).emails.send({
        from: formatFrom(message.from, sender),
        to,
        subject: message.subject ?? "",
        html: typeof message.html === "string" ? message.html : undefined,
        text: typeof message.text === "string" ? message.text : undefined,
      } as Parameters<Resend["emails"]["send"]>[0]);
      if (error) {
        payload.logger.error({ msg: "Email send failed", subject: message.subject, error: error.message });
        throw new Error(`Email send failed: ${error.message}`);
      }
      payload.logger.info({ msg: "Email sent", subject: message.subject, recipients: to.length });
    },
  };
};
