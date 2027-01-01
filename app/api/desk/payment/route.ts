import config from "@payload-config";
import { getPayload } from "payload";
import type { PaymentMethod, PaymentStatus } from "@/src/lib/desk/summary";

const STATUSES: PaymentStatus[] = ["unpaid", "paid", "no_show"];
const METHODS: PaymentMethod[] = ["cash", "cash_app", "apple_pay", "other"];

export async function POST(req: Request) {
  const payload = await getPayload({ config });
  const { user } = await payload.auth({ headers: req.headers });
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    id?: unknown;
    status?: unknown;
    method?: unknown;
    amount?: unknown;
  } | null;
  const id = body?.id;
  const status = body?.status as PaymentStatus;
  const method = body?.method as PaymentMethod | undefined;
  const amount = body?.amount;

  if ((typeof id !== "string" && typeof id !== "number") || !STATUSES.includes(status)) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (status === "paid" && (!method || !METHODS.includes(method))) {
    return Response.json({ error: "Pick how they paid." }, { status: 400 });
  }
  if (amount !== undefined && amount !== null && (typeof amount !== "number" || !(amount >= 0) || amount > 10000)) {
    return Response.json({ error: "Bad amount." }, { status: 400 });
  }

  const paid = status === "paid";
  const doc = await payload.update({
    collection: "bookings",
    id,
    data: {
      paymentStatus: status,
      paymentMethod: paid ? method : null,
      amountPaid: paid ? ((amount as number | null | undefined) ?? null) : null,
      paidAt: paid ? new Date().toISOString() : null,
    },
    user,
    overrideAccess: false,
    depth: 0,
  });

  return Response.json({
    id: doc.id,
    paymentStatus: doc.paymentStatus,
    paymentMethod: doc.paymentMethod,
    amountPaid: doc.amountPaid,
  });
}
