import {NextRequest,NextResponse} from "next/server";import Razorpay from "razorpay";import {createHmac} from "node:crypto";import {constantTimeEqual} from "@/lib/security";import {createSupabaseAdminClient} from "@/lib/supabase/admin";import {hasSupabaseServerConfig,serverEnv} from "@/lib/env";import {readText} from "@/lib/http";
export const runtime = "nodejs";

type PaymentEvent = { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };

export async function POST(request: NextRequest) {
  if (!serverEnv.razorpayWebhookSecret || !serverEnv.razorpayKeySecret || !serverEnv.razorpayKeyId || !hasSupabaseServerConfig()) {
    return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 });
  }
  const raw = await readText(request, 1024 * 1024);
  if (raw === null) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
  const signature = request.headers.get("x-razorpay-signature") || "";
  const expected = createHmac("sha256", serverEnv.razorpayWebhookSecret).update(raw).digest("hex");
  if (!constantTimeEqual(expected, signature)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });

  let event: PaymentEvent;
  try { event = JSON.parse(raw) as PaymentEvent; }
  catch { return NextResponse.json({ error: "Invalid payload." }, { status: 400 }); }
  const paymentId = event.payload?.payment?.entity?.id;
  const orderId = event.payload?.payment?.entity?.order_id;
  if (!paymentId || !orderId || paymentId.length > 100 || orderId.length > 100) return NextResponse.json({ received: true });

  const db = createSupabaseAdminClient();
  if (!db) return NextResponse.json({ error: "Server unavailable." }, { status: 503 });
  const { data: record } = await db.from("payments").select("id,amount_inr,status").eq("razorpay_order_id", orderId).maybeSingle();
  if (!record) return NextResponse.json({ received: true });
  if (event.event === "payment.captured" || event.event === "order.paid") {
    try {
      const razorpay = new Razorpay({ key_id: serverEnv.razorpayKeyId!, key_secret: serverEnv.razorpayKeySecret! });
      const confirmed = await razorpay.payments.fetch(paymentId);
      if (confirmed.order_id !== orderId || confirmed.status !== "captured" || confirmed.amount !== record.amount_inr * 100 || confirmed.currency !== "INR") return NextResponse.json({ received: true });
      const { error } = await db.rpc("activate_paid_payment", { p_payment_id: record.id, p_razorpay_payment_id: paymentId });
      if (error) return NextResponse.json({ error: "Entitlement activation pending." }, { status: 503 });
    } catch {
      return NextResponse.json({ error: "Payment verification pending." }, { status: 503 });
    }
  } else if (event.event === "payment.failed") {
    await db.from("payments").update({ status: "pending", failure_code: "PAYMENT_ATTEMPT_FAILED", updated_at: new Date().toISOString() }).eq("id", record.id).neq("status", "paid");
  }
  return NextResponse.json({ received: true });
}
