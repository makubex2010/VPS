import { getD1 } from "@/lib/d1";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ProductRow = {
  id: string;
  category: "vps" | "cloud_phone";
  name: string;
  specifications_json: string;
};
type PlanRow = {
  id: string;
  product_id: string;
  term_unit: "hour" | "day" | "month" | "quarter" | "year";
  term_count: number;
  price_twd: number;
};

const allowedTerms = new Set(["day", "month", "quarter", "year"]);

export async function POST(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) {
    return Response.json(
      { error: "請先登入會員帳號。" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return Response.json({ error: "請求來源驗證失敗。" }, { status: 403 });
  }

  if (!request.headers.get("Content-Type")?.toLowerCase().includes("application/json")) {
    return Response.json({ error: "請使用 JSON 格式送出訂單。" }, { status: 415 });
  }

  try {
    const body = await request.json() as {
      productId?: unknown;
      planId?: unknown;
      operatingSystem?: unknown;
    };

    if (
      typeof body.productId !== "string" ||
      !/^[a-zA-Z0-9_-]{2,64}$/.test(body.productId) ||
      typeof body.planId !== "string" ||
      !/^[a-zA-Z0-9_-]{2,80}$/.test(body.planId) ||
      (body.operatingSystem !== undefined &&
        (typeof body.operatingSystem !== "string" || body.operatingSystem.length > 100))
    ) {
      return Response.json({ error: "商品、租期或作業系統資料格式錯誤。" }, { status: 400 });
    }

    const db = getD1();
    const product = await db.prepare(
      "SELECT id, category, name, specifications_json FROM products WHERE id = ? AND active = 1",
    ).bind(body.productId).first<ProductRow>();

    if (!product) {
      return Response.json({ error: "此商品目前不存在或已停止銷售。" }, { status: 404 });
    }

    const plan = await db.prepare(
      "SELECT id, product_id, term_unit, term_count, price_twd FROM rental_plans WHERE id = ? AND product_id = ? AND active = 1",
    ).bind(body.planId, product.id).first<PlanRow>();

    if (!plan || !allowedTerms.has(plan.term_unit) || plan.price_twd <= 0) {
      return Response.json({ error: "此租期目前不可購買，請重新選擇方案。" }, { status: 400 });
    }

    let specifications: Record<string, unknown> = {};
    try {
      specifications = JSON.parse(product.specifications_json || "{}") as Record<string, unknown>;
    } catch {
      return Response.json({ error: "商品規格設定異常，暫時無法建立訂單。" }, { status: 503 });
    }

    let selectedOperatingSystem: string | null = null;
    if (product.category === "vps") {
      const options = Array.isArray(specifications.os_options)
        ? specifications.os_options.filter((value): value is string => typeof value === "string")
        : [];
      if (typeof body.operatingSystem !== "string" || !options.includes(body.operatingSystem)) {
        return Response.json({ error: "請選擇此 VPS 商品目前支援的作業系統。" }, { status: 400 });
      }
      selectedOperatingSystem = body.operatingSystem;
    } else if (body.operatingSystem !== undefined) {
      return Response.json({ error: "雲手機方案不需要選擇 VPS 作業系統。" }, { status: 400 });
    }

    const orderId = crypto.randomUUID();
    const itemId = crypto.randomUUID();
    const rentalId = crypto.randomUUID();
    const snapshot = JSON.stringify({
      productName: product.name,
      category: product.category,
      termUnit: plan.term_unit,
      termCount: plan.term_count,
      operatingSystem: selectedOperatingSystem,
      specifications,
    });

    // D1 batch is transactional: the order, item, queued rental and audit record
    // are committed together or not at all. No payment or provider call is made here.
    await db.batch([
      db.prepare(
        "INSERT INTO orders (id, user_id, status, subtotal_twd, total_twd, currency) VALUES (?, ?, 'pending_payment', ?, ?, 'TWD')",
      ).bind(orderId, user.id, plan.price_twd, plan.price_twd),
      db.prepare(
        "INSERT INTO order_items (id, order_id, product_id, plan_id, quantity, unit_price_twd, term_snapshot_json) VALUES (?, ?, ?, ?, 1, ?, ?)",
      ).bind(itemId, orderId, product.id, plan.id, plan.price_twd, snapshot),
      db.prepare(
        "INSERT INTO rental_instances (id, order_item_id, status) VALUES (?, ?, 'queued')",
      ).bind(rentalId, itemId),
      db.prepare(
        "INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, metadata_json) VALUES (?, ?, 'order.created', 'order', ?, ?)",
      ).bind(crypto.randomUUID(), user.id, orderId, JSON.stringify({
        productId: product.id,
        planId: plan.id,
        amountTwd: plan.price_twd,
        category: product.category,
      })),
    ]);

    return Response.json({
      ok: true,
      order: {
        id: orderId,
        status: "pending_payment",
        amountTwd: plan.price_twd,
        currency: "TWD",
        productName: product.name,
        termUnit: plan.term_unit,
        termCount: plan.term_count,
        operatingSystem: selectedOperatingSystem,
        rentalStatus: "queued",
      },
      message: "訂單已建立，目前尚未付款。付款與設備開通功能完成串接後，才能繼續交付服務。",
    }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Order creation failed", error instanceof Error ? error.message : String(error));
    return Response.json(
      { error: "訂單建立失敗，請稍後再試。" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
