
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

const SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  Deno.env.get("SERVICE_ROLE_KEY") ||
  "";

const PAYSTACK_SECRET_KEY = Deno.env.get("PAYSTACK_SECRET_KEY")!;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const allowedOrigins = new Set([
  "https://valuedam.com.ng",
  "https://www.valuedam.com.ng",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(origin: string | null) {
  const allowedOrigin =
    origin && allowedOrigins.has(origin) ? origin : "";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  origin: string | null,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json",
    },
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders(origin),
    });
  }

  if (req.method !== "POST") {
    return jsonResponse(
      { success: false, message: "Method not allowed." },
      405,
      origin,
    );
  }

  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse(
      { success: false, message: "Origin not allowed." },
      403,
      origin,
    );
  }

  try {
    if (
      !SUPABASE_URL ||
      !SERVICE_ROLE_KEY ||
      !PAYSTACK_SECRET_KEY
    ) {
      throw new Error("Required server configuration is missing.");
    }

    const body = await req.json();

    const reference =
      typeof body.reference === "string"
        ? body.reference.trim()
        : "";

    const paymentToken =
      typeof body.payment_token === "string"
        ? body.payment_token.trim()
        : "";

    if (!reference || !paymentToken) {
      return jsonResponse(
        {
          success: false,
          message: "Payment reference and payment token are required.",
        },
        400,
        origin,
      );
    }

    if (reference.length > 150 || paymentToken.length > 200) {
      return jsonResponse(
        { success: false, message: "Invalid payment details." },
        400,
        origin,
      );
    }

    // Hash the private checkout token.
    // Never store or log the original token.
    const tokenHash = await sha256(paymentToken);

    // Retrieve the payment transaction.
    const { data: transaction, error: transactionError } =
      await supabase
        .from("store_payment_transactions")
        .select(
          "id, order_id, reference, amount, currency, status, provider",
        )
        .eq("reference", reference)
        .eq("provider", "paystack")
        .maybeSingle();

    if (transactionError) {
      console.error(
        "Transaction lookup failed:",
        transactionError.message,
      );

      throw new Error("Could not retrieve payment transaction.");
    }

    if (!transaction) {
      return jsonResponse(
        {
          success: false,
          message: "Payment transaction not found.",
        },
        404,
        origin,
      );
    }

    // SECURITY CHECK:
    // The supplied token must belong to this exact order.
    // This check also applies to already-confirmed payments.
    const { data: checkoutToken, error: tokenError } =
      await supabase
        .from("store_payment_checkout_tokens")
        .select("order_id, expires_at, used_at")
        .eq("token_hash", tokenHash)
        .eq("order_id", transaction.order_id)
        .maybeSingle();

    if (tokenError) {
      console.error(
        "Checkout token lookup failed:",
        tokenError.message,
      );

      throw new Error("Could not validate payment credentials.");
    }

    if (!checkoutToken) {
      return jsonResponse(
        {
          success: false,
          message: "Invalid payment token for this transaction.",
        },
        403,
        origin,
      );
    }

    // An already-confirmed payment can be checked again using
    // its original token, even though that token was consumed
    // during successful payment confirmation.
    if (transaction.status === "success") {
      const { data: order, error: orderError } = await supabase
        .from("store_orders")
        .select("id, order_number, payment_status")
        .eq("id", transaction.order_id)
        .maybeSingle();

      if (orderError || !order) {
        throw new Error("Could not retrieve the confirmed order.");
      }

      if (order.payment_status !== "paid") {
        throw new Error(
          "Payment and order records are inconsistent. Please contact support.",
        );
      }

      return jsonResponse(
        {
          success: true,
          already_confirmed: true,
          message: "This payment has already been verified.",
          order_id: order.id,
          order_number: order.order_number,
          payment_status: order.payment_status,
        },
        200,
        origin,
      );
    }

    if (transaction.status !== "pending") {
      return jsonResponse(
        {
          success: false,
          message: "This payment transaction is no longer pending.",
        },
        409,
        origin,
      );
    }

    // Pending transactions must have an unused, unexpired token.
    const tokenExpiry = new Date(
      checkoutToken.expires_at,
    ).getTime();

    if (
      checkoutToken.used_at !== null ||
      !Number.isFinite(tokenExpiry) ||
      tokenExpiry <= Date.now()
    ) {
      return jsonResponse(
        {
          success: false,
          message:
            "This payment session has expired or has already been used. Please resume checkout.",
        },
        409,
        origin,
      );
    }

    // Verify the transaction directly with Paystack.
    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
          Accept: "application/json",
        },
      },
    );

    const paystackResult = await paystackResponse.json();

    if (!paystackResponse.ok || paystackResult.status !== true) {
      console.error(
        "Paystack verification request failed:",
        paystackResult.message || paystackResponse.status,
      );

      return jsonResponse(
        {
          success: false,
          message:
            "Paystack could not verify this payment. Please try again.",
        },
        502,
        origin,
      );
    }

    const verified = paystackResult.data;

    // A pending, abandoned, failed or unknown gateway status
    // must never be treated as a successful payment.
    if (!verified || verified.status !== "success") {
      return jsonResponse(
        {
          success: false,
          message:
            "Paystack has not confirmed a successful payment.",
          gateway_status: verified?.status || "unknown",
        },
        402,
        origin,
      );
    }

    // Verify the reference returned by Paystack.
    if (verified.reference !== reference) {
      throw new Error("Paystack reference does not match.");
    }

    // Paystack amounts are in kobo.
    // Database transaction amounts are in naira.
    const verifiedAmount = Number(verified.amount) / 100;

    if (
      !Number.isFinite(verifiedAmount) ||
      verifiedAmount <= 0 ||
      Math.round(verifiedAmount * 100) !==
        Math.round(Number(transaction.amount) * 100)
    ) {
      throw new Error(
        "Verified amount does not match the transaction.",
      );
    }

    const verifiedCurrency = String(
      verified.currency || "",
    ).toUpperCase();

    if (
      verifiedCurrency !==
      String(transaction.currency).toUpperCase()
    ) {
      throw new Error(
        "Verified currency does not match the transaction.",
      );
    }

    if (
      verified.id === undefined ||
      verified.id === null
    ) {
      throw new Error("Paystack transaction ID is missing.");
    }

    // Send only verified information to the protected RPC.
    // The RPC performs the final atomic confirmation.
    const gatewaySummary = JSON.stringify({
      status: verified.status,
      reference: verified.reference,
      channel: verified.channel,
      currency: verified.currency,
      amount: verified.amount,
      transaction_date: verified.transaction_date,
    });

    const { data: confirmation, error: confirmationError } =
      await supabase.rpc("store_paystack_confirm_payment", {
        p_reference: reference,
        p_token_hash: tokenHash,
        p_gateway_transaction_id: String(verified.id),
        p_gateway_status: String(verified.status),
        p_gateway_response: gatewaySummary,
        p_verified_amount: verifiedAmount,
        p_verified_currency: verifiedCurrency,
        p_verified_status: String(verified.status),
      });

    if (confirmationError) {
      console.error(
        "Database payment confirmation failed:",
        confirmationError.message,
      );

      throw new Error(
        "Paystack verified the payment, but order confirmation needs attention. Please contact support before attempting another payment.",
      );
    }

    return jsonResponse(
      confirmation as Record<string, unknown>,
      200,
      origin,
    );
  } catch (error) {
    console.error(
      "Paystack verification error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonResponse(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Payment verification failed.",
      },
      400,
      origin,
    );
  }
});
