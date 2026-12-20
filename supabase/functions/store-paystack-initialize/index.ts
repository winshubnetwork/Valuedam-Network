
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").trim();
const SERVICE_ROLE_KEY = (
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SERVICE_ROLE_KEY") ??
  ""
).trim();
const PAYSTACK_SECRET_KEY = (
  Deno.env.get("PAYSTACK_SECRET_KEY") ?? ""
).trim();

const ALLOWED_ORIGINS = new Set([
  "https://valuedam.com.ng",
  "https://www.valuedam.com.ng",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

type PaymentChannel = "card" | "bank_transfer";

function jsonResponse(
  body: Record<string, unknown>,
  status = 200,
  origin = "",
) {
  const allowedOrigin = ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://valuedam.com.ng";

  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": allowedOrigin,
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));

  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(value);
}

function getBearerToken(request: Request): string {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? "";
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin") ?? "";

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin)
          ? origin
          : "https://valuedam.com.ng",
        "Access-Control-Allow-Headers":
          "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }

  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, origin);
  }

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse({ error: "This origin is not allowed." }, 403, origin);
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !PAYSTACK_SECRET_KEY) {
    console.error("Paystack initialization configuration is incomplete.");
    return jsonResponse(
      { error: "Online payment is temporarily unavailable." },
      500,
      origin,
    );
  }

  if (
    /[\r\n]/.test(SUPABASE_URL) ||
    /[\r\n]/.test(SERVICE_ROLE_KEY) ||
    /[\r\n]/.test(PAYSTACK_SECRET_KEY)
  ) {
    return jsonResponse(
      { error: "Online payment is temporarily unavailable." },
      500,
      origin,
    );
  }

  let releasePaymentLock: (() => Promise<void>) | null = null;

  try {
    const body = await request.json();

    const orderId = String(body.order_id ?? "").trim();
    const uploadToken = String(body.upload_token ?? "").trim();
    const channel = String(body.channel ?? "").trim() as PaymentChannel;

    if (!isValidUuid(orderId)) {
      return jsonResponse({ error: "Invalid order." }, 400, origin);
    }

    if (!["card", "bank_transfer"].includes(channel)) {
      return jsonResponse(
        { error: "Select a supported Paystack payment method." },
        400,
        origin,
      );
    }

    if (uploadToken && !/^[a-f0-9]{64}$/i.test(uploadToken)) {
      return jsonResponse(
        { error: "Your checkout authorization is invalid." },
        401,
        origin,
      );
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          "X-Client-Info": "valuedam-paystack-initialize",
        },
      },
    });

    // ---------------------------------------------------------
    // BEGIN: CUSTOMER OR GUEST AUTHORIZATION
    // ---------------------------------------------------------

    const bearerToken = getBearerToken(request);
    let authenticatedUserId: string | null = null;

    if (bearerToken) {
      const { data: authData, error: authError } =
        await supabase.auth.getUser(bearerToken);

      if (authError || !authData.user) {
        return jsonResponse(
          { error: "Your login session is invalid. Please sign in again." },
          401,
          origin,
        );
      }

      authenticatedUserId = authData.user.id;
    }

    // Read the order from the database. Never trust client-supplied totals.
    const { data: order, error: orderError } = await supabase
      .from("store_orders")
      .select(
        "id, order_number, customer_name, customer_email, customer_user_id, total, order_status, payment_status",
      )
      .eq("id", orderId)
      .maybeSingle();

    if (orderError) {
      console.error("Order lookup failed:", orderError.message);
      return jsonResponse(
        { error: "We could not load your order." },
        500,
        origin,
      );
    }

    if (!order) {
      return jsonResponse({ error: "Order not found." }, 404, origin);
    }

    if (authenticatedUserId) {
      // A signed-in customer must own this order.
      if (order.customer_user_id !== authenticatedUserId) {
        return jsonResponse(
          { error: "You are not authorized to pay for this order." },
          403,
          origin,
        );
      }
    } else {
      // Guest checkout continues to require its original upload token.
      if (!uploadToken) {
        return jsonResponse(
          { error: "Checkout authorization is required." },
          401,
          origin,
        );
      }

      const uploadTokenHash = await sha256Hex(uploadToken);

      const { data: uploadAuthorization, error: uploadTokenError } =
        await supabase
          .from("store_payment_proof_upload_tokens")
          .select("order_id")
          .eq("token_hash", uploadTokenHash)
          .eq("order_id", orderId)
          .is("used_at", null)
          .gt("expires_at", new Date().toISOString())
          .maybeSingle();

      if (uploadTokenError) {
        console.error(
          "Guest checkout authorization lookup failed:",
          uploadTokenError.message,
        );
        return jsonResponse(
          { error: "We could not verify your checkout authorization." },
          500,
          origin,
        );
      }

      if (!uploadAuthorization) {
        return jsonResponse(
          {
            error:
              "Your checkout authorization is invalid or expired. Please contact the store for assistance.",
          },
          401,
          origin,
        );
      }
    }

    // ---------------------------------------------------------
    // END: CUSTOMER OR GUEST AUTHORIZATION
    // ---------------------------------------------------------

    // ---------------------------------------------------------
    // BEGIN: ATOMIC PER-ORDER PAYMENT INITIALIZATION LOCK
    // ---------------------------------------------------------

    const paymentLockToken = crypto.randomUUID();

    const { data: lockAcquired, error: lockAcquireError } = await supabase.rpc(
      "store_acquire_payment_initialization_lock",
      {
        p_order_id: order.id,
        p_lock_token: paymentLockToken,
        p_lock_seconds: 600,
      },
    );

    if (lockAcquireError) {
      console.error(
        "Payment initialization lock failed:",
        lockAcquireError.message,
      );
      return jsonResponse(
        { error: "We could not safely prepare this payment. Please try again." },
        500,
        origin,
      );
    }

    if (lockAcquired !== true) {
      return jsonResponse(
        {
          error:
            "A payment request for this order is already being processed. Please wait a moment and try again.",
        },
        409,
        origin,
      );
    }

    // Always attempt to release only this request's lock. The database
    // expiry remains a fallback if the function is terminated unexpectedly.
    releasePaymentLock = async () => {
      try {
        const { error: releaseError } = await supabase.rpc(
          "store_release_payment_initialization_lock",
          {
            p_order_id: order.id,
            p_lock_token: paymentLockToken,
          },
        );

        if (releaseError) {
          console.error(
            "Payment initialization lock release failed:",
            releaseError.message,
          );
        }
      } catch (releaseError) {
        console.error(
          "Unexpected payment lock release error:",
          releaseError instanceof Error
            ? releaseError.message
            : "Unknown error",
        );
      }
    };

    // ---------------------------------------------------------
    // END: ATOMIC PER-ORDER PAYMENT INITIALIZATION LOCK
    // ---------------------------------------------------------

    if (String(order.order_status).toLowerCase() === "cancelled") {
      return jsonResponse(
        { error: "This order has been cancelled." },
        409,
        origin,
      );
    }

    if (String(order.payment_status).toLowerCase() !== "unpaid") {
      return jsonResponse(
        { error: "This order is not awaiting payment." },
        409,
        origin,
      );
    }

    const email = String(order.customer_email ?? "").trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(
        { error: "A valid customer email is required for Paystack." },
        400,
        origin,
      );
    }

    // ---------------------------------------------------------
    // BEGIN: SERVER-SIDE PAYMENT SETTINGS
    // ---------------------------------------------------------

    const { data: settings, error: settingsError } = await supabase
      .from("store_settings")
      .select(
        "currency, paystack_enabled, paystack_card_enabled, paystack_bank_transfer_enabled, paystack_mode",
      )
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (settingsError || !settings) {
      console.error("Unable to load Paystack settings:", settingsError?.message);
      return jsonResponse(
        { error: "Payment settings could not be loaded." },
        500,
        origin,
      );
    }

    if (settings.paystack_enabled !== true) {
      return jsonResponse(
        { error: "Paystack payments are currently unavailable." },
        403,
        origin,
      );
    }

    if (channel === "card" && settings.paystack_card_enabled !== true) {
      return jsonResponse(
        { error: "Paystack card payments are currently disabled." },
        403,
        origin,
      );
    }

    if (
      channel === "bank_transfer" &&
      settings.paystack_bank_transfer_enabled !== true
    ) {
      return jsonResponse(
        { error: "Paystack bank transfer is currently disabled." },
        403,
        origin,
      );
    }

    const mode = String(settings.paystack_mode ?? "test").toLowerCase();

    if (!["test", "live"].includes(mode)) {
      return jsonResponse(
        { error: "The Paystack payment mode is invalid." },
        500,
        origin,
      );
    }

    const expectedKeyPrefix = mode === "test" ? "sk_test_" : "sk_live_";

    if (!PAYSTACK_SECRET_KEY.startsWith(expectedKeyPrefix)) {
      console.error("Paystack secret key does not match configured mode.");
      return jsonResponse(
        { error: "Paystack is not configured for the selected payment mode." },
        500,
        origin,
      );
    }

    const currency = String(settings.currency ?? "NGN").toUpperCase();

    if (currency !== "NGN") {
      return jsonResponse(
        { error: "Paystack checkout currently supports NGN orders only." },
        400,
        origin,
      );
    }

    const orderTotal = Number(order.total);
    const amountInKobo = Math.round(orderTotal * 100);

    if (
      !Number.isFinite(orderTotal) ||
      orderTotal <= 0 ||
      !Number.isSafeInteger(amountInKobo) ||
      Math.abs(orderTotal * 100 - amountInKobo) > 0.00001
    ) {
      return jsonResponse(
        { error: "The order total is invalid for payment." },
        400,
        origin,
      );
    }

    // ---------------------------------------------------------
    // END: SERVER-SIDE PAYMENT SETTINGS
    // ---------------------------------------------------------

    // ---------------------------------------------------------
    // BEGIN: RECONCILE EXISTING PENDING PAYSTACK ATTEMPTS
    // ---------------------------------------------------------

    const { data: pendingTransactions, error: pendingError } =
      await supabase
        .from("store_payment_transactions")
        .select("id, reference, amount, currency, status")
        .eq("order_id", order.id)
        .eq("provider", "paystack")
        .eq("status", "pending")
        .order("created_at", { ascending: false });

    if (pendingError) {
      console.error("Pending transaction lookup failed:", pendingError.message);
      return jsonResponse(
        { error: "We could not check your previous payment attempts." },
        500,
        origin,
      );
    }

    let successfulExistingReference: string | null = null;
    let successfulExistingCount = 0;
    let unresolvedExistingReference: string | null = null;
    let unresolvedGatewayStatus: string | null = null;

    for (const transaction of pendingTransactions ?? []) {
      // Do not let an old or mismatched transaction be used for this order.
      if (
        Math.round(Number(transaction.amount) * 100) !== amountInKobo ||
        String(transaction.currency).toUpperCase() !== currency
      ) {
        return jsonResponse(
          {
            error:
              "A previous payment attempt needs store review before another payment can be started.",
          },
          409,
          origin,
        );
      }

      let verifyResponse: Response;

      try {
        verifyResponse = await fetch(
          `https://api.paystack.co/transaction/verify/${encodeURIComponent(transaction.reference)}`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
              Accept: "application/json",
            },
          },
        );
      } catch {
        return jsonResponse(
          {
            error:
              "We could not check a previous Paystack attempt. Please try again later before starting another payment.",
          },
          503,
          origin,
        );
      }

      let verifyResult: Record<string, unknown>;

      try {
        verifyResult = await verifyResponse.json();
      } catch {
        return jsonResponse(
          { error: "Paystack returned an unreadable verification response." },
          502,
          origin,
        );
      }

      if (!verifyResponse.ok || verifyResult.status !== true) {
        return jsonResponse(
          {
            error:
              "A previous payment attempt could not be reconciled. Please contact the store before trying again.",
          },
          409,
          origin,
        );
      }

      const verified = verifyResult.data as Record<string, unknown> | null;

      if (
        !verified ||
        verified.reference !== transaction.reference
      ) {
        return jsonResponse(
          { error: "Paystack returned an inconsistent payment reference." },
          502,
          origin,
        );
      }

      const gatewayStatus = String(verified.status ?? "").toLowerCase();

      if (gatewayStatus === "success") {
        const verifiedAmount = Number(verified.amount) / 100;
        const verifiedCurrency = String(verified.currency ?? "").toUpperCase();

        if (
          !Number.isFinite(verifiedAmount) ||
          Math.round(verifiedAmount * 100) !== amountInKobo ||
          verifiedCurrency !== currency ||
          verified.id === undefined ||
          verified.id === null
        ) {
          return jsonResponse(
            {
              error:
                "Paystack reports a successful attempt, but its details need store review. Do not pay again.",
            },
            409,
            origin,
          );
        }

        successfulExistingCount += 1;
        successfulExistingReference = transaction.reference;
        continue;
      }

      if (gatewayStatus === "failed" || gatewayStatus === "abandoned") {
        const { error: updateError } = await supabase
          .from("store_payment_transactions")
          .update({
            status: "failed",
            gateway_status: gatewayStatus,
            updated_at: new Date().toISOString(),
          })
          .eq("id", transaction.id)
          .eq("status", "pending");

        if (updateError) {
          console.error("Unable to reconcile failed attempt:", updateError.message);
          return jsonResponse(
            { error: "A previous payment attempt needs store review." },
            500,
            origin,
          );
        }

        continue;
      }

      // Continue checking every pending reference. A second reference could
      // also have succeeded, so do not stop at the first unresolved attempt.
      unresolvedExistingReference ??= transaction.reference;
      unresolvedGatewayStatus ??= gatewayStatus || "unknown";
    }

    // Multiple successful charges for one order require manual reconciliation.
    if (successfulExistingCount > 1) {
      return jsonResponse(
        {
          error:
            "More than one successful Paystack attempt was found for this order. Do not pay again; store review is required.",
        },
        409,
        origin,
      );
    }

    // If one attempt succeeded while another remains unresolved, do not
    // automatically confirm or start another attempt.
    if (successfulExistingCount === 1 && unresolvedExistingReference) {
      return jsonResponse(
        {
          error:
            "A successful payment and another unresolved Paystack attempt were found. Do not pay again; store review is required.",
        },
        409,
        origin,
      );
    }

    if (unresolvedExistingReference) {
      return jsonResponse(
        {
          error:
            "A previous Paystack payment attempt is still active or awaiting confirmation. Please wait or contact the store before trying again.",
          existing_reference: unresolvedExistingReference,
          gateway_status: unresolvedGatewayStatus,
        },
        409,
        origin,
      );
    }

    // ---------------------------------------------------------
    // END: RECONCILE EXISTING PENDING PAYSTACK ATTEMPTS
    // ---------------------------------------------------------

    // Create a new short-lived token for the protected confirmation RPC.
    // The RPC requires a token associated with the same order.
    const checkoutToken = randomToken();
    const checkoutTokenHash = await sha256Hex(checkoutToken);
    const checkoutTokenExpiresAt = new Date(
      Date.now() + 30 * 60 * 1000,
    ).toISOString();

    const { error: tokenInsertError } = await supabase
      .from("store_payment_checkout_tokens")
      .insert({
        order_id: order.id,
        token_hash: checkoutTokenHash,
        expires_at: checkoutTokenExpiresAt,
      });

    if (tokenInsertError) {
      console.error("Checkout token creation failed:", tokenInsertError.message);
      return jsonResponse(
        { error: "We could not prepare secure payment authorization." },
        500,
        origin,
      );
    }

    // If Paystack already reports a successful payment, return its
    // reference and the fresh token so the existing verification
    // function can complete the protected database confirmation.
    if (successfulExistingReference) {
      return jsonResponse(
        {
          success: true,
          requires_verification: true,
          order_id: order.id,
          order_number: order.order_number,
          reference: successfulExistingReference,
          payment_token: checkoutToken,
          payment_token_expires_at: checkoutTokenExpiresAt,
        },
        200,
        origin,
      );
    }

    // ---------------------------------------------------------
    // BEGIN: CREATE A NEW PAYSTACK ATTEMPT
    // ---------------------------------------------------------

    const reference = `VD-${crypto.randomUUID().replace(/-/g, "")}`;

    const { data: transaction, error: transactionInsertError } =
      await supabase
        .from("store_payment_transactions")
        .insert({
          order_id: order.id,
          provider: "paystack",
          reference,
          amount: orderTotal,
          currency,
          payment_channel: channel,
          status: "pending",
          gateway_status: "initializing",
        })
        .select("id")
        .single();

    if (transactionInsertError || !transaction) {
      console.error(
        "Payment transaction creation failed:",
        transactionInsertError?.message,
      );

      await supabase
        .from("store_payment_checkout_tokens")
        .delete()
        .eq("token_hash", checkoutTokenHash);

      return jsonResponse(
        { error: "We could not create your payment transaction." },
        500,
        origin,
      );
    }

    const callbackOrigin = ALLOWED_ORIGINS.has(origin)
      ? origin
      : "https://valuedam.com.ng";

    const callbackUrl =
      `${callbackOrigin}/store/checkout?payment=paystack`;

    let paystackResponse: Response;

    try {
      paystackResponse = await fetch(
        "https://api.paystack.co/transaction/initialize",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            email,
            amount: String(amountInKobo),
            currency,
            reference,
            callback_url: callbackUrl,
            channels: [channel],
            metadata: {
              order_id: order.id,
              order_number: order.order_number,
              store: "Valuedam Online Store",
            },
          }),
        },
      );
    } catch {
      await supabase
        .from("store_payment_transactions")
        .update({
          gateway_status: "initialization_unknown",
          updated_at: new Date().toISOString(),
        })
        .eq("id", transaction.id);

      return jsonResponse(
        {
          error:
            "We could not confirm whether Paystack received the initialization request. Please contact the store before trying again.",
        },
        502,
        origin,
      );
    }

    let paystackResult: Record<string, unknown>;

    try {
      paystackResult = await paystackResponse.json();
    } catch {
      await supabase
        .from("store_payment_transactions")
        .update({
          gateway_status: "initialization_response_invalid",
          updated_at: new Date().toISOString(),
        })
        .eq("id", transaction.id);

      return jsonResponse(
        { error: "Paystack returned an invalid initialization response." },
        502,
        origin,
      );
    }

    const paystackData = paystackResult.data as Record<string, unknown> | null;

    if (
      !paystackResponse.ok ||
      paystackResult.status !== true ||
      !paystackData?.authorization_url ||
      !paystackData?.access_code ||
      paystackData.reference !== reference
    ) {
      console.error("Paystack initialization unsuccessful:", {
        status: paystackResponse.status,
        message: paystackResult.message,
      });

      await supabase
        .from("store_payment_transactions")
        .update({
          status: "failed",
          gateway_status: "initialization_failed",
          gateway_response: String(
            paystackResult.message ?? "Paystack initialization failed",
          ).slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", transaction.id);

      await supabase
        .from("store_payment_checkout_tokens")
        .delete()
        .eq("token_hash", checkoutTokenHash);

      return jsonResponse(
        { error: "Paystack could not initialize this payment. Please try again." },
        502,
        origin,
      );
    }

    const { error: transactionUpdateError } = await supabase
      .from("store_payment_transactions")
      .update({
        authorization_url: String(paystackData.authorization_url),
        access_code: String(paystackData.access_code),
        gateway_status: "initialized",
        gateway_response: String(
          paystackResult.message ?? "Authorization URL created",
        ).slice(0, 500),
        updated_at: new Date().toISOString(),
      })
      .eq("id", transaction.id);

    if (transactionUpdateError) {
      console.error(
        "Unable to save Paystack authorization:",
        transactionUpdateError.message,
      );

      return jsonResponse(
        {
          error:
            "Payment was initialized but could not be prepared for checkout. Please contact the store before trying again.",
        },
        500,
        origin,
      );
    }

    return jsonResponse(
      {
        success: true,
        order_id: order.id,
        order_number: order.order_number,
        reference,
        authorization_url: paystackData.authorization_url,
        payment_token: checkoutToken,
        payment_token_expires_at: checkoutTokenExpiresAt,
        payment_channel: channel,
      },
      200,
      origin,
    );

    // ---------------------------------------------------------
    // END: CREATE A NEW PAYSTACK ATTEMPT
    // ---------------------------------------------------------
  } catch (error) {
    console.error(
      "Unexpected Paystack initialization error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonResponse(
      { error: "Something went wrong while preparing your payment." },
      500,
      origin,
    );
  } finally {
    if (releasePaymentLock) {
      await releasePaymentLock();
    }
  }
});
