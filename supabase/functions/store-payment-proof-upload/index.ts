
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = (
  Deno.env.get("SUPABASE_URL") ?? ""
).trim();

const SERVICE_ROLE_KEY = (
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
  Deno.env.get("SERVICE_ROLE_KEY") ??
  ""
).trim();

const BUCKET_NAME = "store-payment-proofs";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_ORIGINS = new Set([
  "https://valuedam.com.ng",
  "https://www.valuedam.com.ng",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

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

function hasValidFileSignature(
  bytes: Uint8Array,
  mimeType: string,
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  }

  if (mimeType === "application/pdf") {
    return (
      bytes.length >= 5 &&
      String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-"
    );
  }

  return false;
}

function safeOriginalFileName(name: string): string {
  const cleaned = name
    .replace(/[/\\]/g, "_")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();

  return cleaned.slice(0, 200) || "payment-proof";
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
    return jsonResponse(
      { error: "Method not allowed." },
      405,
      origin,
    );
  }

  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return jsonResponse(
      { error: "This origin is not allowed." },
      403,
      origin,
    );
  }

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    console.error("Payment-proof upload configuration is incomplete.");

    return jsonResponse(
      { error: "Receipt upload is temporarily unavailable." },
      500,
      origin,
    );
  }

  // Reject malformed environment values before they reach fetch headers.
  if (
    /[\r\n]/.test(SUPABASE_URL) ||
    /[\r\n]/.test(SERVICE_ROLE_KEY)
  ) {
    console.error(
      "Payment-proof upload configuration contains invalid line breaks.",
    );

    return jsonResponse(
      { error: "Receipt upload is temporarily unavailable." },
      500,
      origin,
    );
  }

  let uploadedPath: string | null = null;
  let supabase: ReturnType<typeof createClient>;

  try {
    supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          "X-Client-Info": "valuedam-payment-proof-upload",
        },
      },
    });
  } catch (error) {
    console.error(
      "Unable to initialize payment-proof client:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return jsonResponse(
      { error: "Receipt upload is temporarily unavailable." },
      500,
      origin,
    );
  }

  try {
    const formData = await request.formData();

    const tokenValue = formData.get("token");
    const fileValue = formData.get("file");
    const noteValue = formData.get("note");

    if (typeof tokenValue !== "string") {
      return jsonResponse(
        { error: "Your receipt upload authorization is missing." },
        400,
        origin,
      );
    }

    const token = tokenValue.trim();

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return jsonResponse(
        { error: "Your receipt upload authorization is invalid." },
        400,
        origin,
      );
    }

    if (!(fileValue instanceof File)) {
      return jsonResponse(
        { error: "Please select a receipt file to upload." },
        400,
        origin,
      );
    }

    const file = fileValue;

    if (file.size <= 0) {
      return jsonResponse(
        { error: "The selected receipt file is empty." },
        400,
        origin,
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return jsonResponse(
        { error: "The receipt file must not exceed 5 MB." },
        400,
        origin,
      );
    }

    const mimeType = file.type.toLowerCase();

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return jsonResponse(
        {
          error:
            "Unsupported receipt format. Upload a JPG, PNG, WebP, or PDF file.",
        },
        400,
        origin,
      );
    }

    const customerNote =
      typeof noteValue === "string" ? noteValue.trim() : "";

    if (customerNote.length > 1000) {
      return jsonResponse(
        { error: "Your receipt note must not exceed 1,000 characters." },
        400,
        origin,
      );
    }

    const fileBytes = new Uint8Array(await file.arrayBuffer());

    if (!hasValidFileSignature(fileBytes, mimeType)) {
      return jsonResponse(
        {
          error:
            "The file content does not match its declared format. Please select a valid receipt.",
        },
        400,
        origin,
      );
    }

    const tokenHash = await sha256Hex(token);

    // Look up the hashed one-time token. Never log the token itself.
    const {
      data: tokenRecord,
      error: tokenError,
    } = await supabase
      .from("store_payment_proof_upload_tokens")
      .select("order_id, expires_at, used_at")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (tokenError) {
      console.error("Receipt token database lookup failed:", {
        code: tokenError.code,
        message: tokenError.message,
      });

      return jsonResponse(
        {
          error:
            "We could not verify your receipt upload. Please try again later.",
        },
        500,
        origin,
      );
    }

    if (!tokenRecord) {
      return jsonResponse(
        {
          error:
            "This receipt upload link is invalid or has expired. Please return to checkout and try again.",
        },
        401,
        origin,
      );
    }

    if (tokenRecord.used_at) {
      return jsonResponse(
        {
          error:
            "This receipt upload link has already been used. Please contact the store if you need help.",
        },
        409,
        origin,
      );
    }

    const expiresAt = new Date(tokenRecord.expires_at).getTime();

    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      return jsonResponse(
        {
          error:
            "This receipt upload link has expired. Please return to checkout and try again.",
        },
        401,
        origin,
      );
    }

    const {
      data: order,
      error: orderError,
    } = await supabase
      .from("store_orders")
      .select("id, order_status, payment_status")
      .eq("id", tokenRecord.order_id)
      .maybeSingle();

    if (orderError) {
      console.error("Receipt order lookup failed:", {
        code: orderError.code,
        message: orderError.message,
      });

      return jsonResponse(
        {
          error:
            "We could not verify your order. Please try again later.",
        },
        500,
        origin,
      );
    }

    if (!order) {
      return jsonResponse(
        { error: "The order associated with this receipt was not found." },
        404,
        origin,
      );
    }

    if (
      String(order.order_status ?? "").toLowerCase() === "cancelled"
    ) {
      return jsonResponse(
        {
          error:
            "A receipt cannot be submitted for a cancelled order.",
        },
        409,
        origin,
      );
    }

    const paymentStatus = String(
      order.payment_status ?? "",
    ).toLowerCase();

    if (!["unpaid", "pending"].includes(paymentStatus)) {
      return jsonResponse(
        {
          error:
            "This order is not awaiting payment proof. Please contact the store if you believe this is incorrect.",
        },
        409,
        origin,
      );
    }

    const extension = EXTENSIONS[mimeType];

    uploadedPath =
      `${order.id}/${crypto.randomUUID()}.${extension}`;

    const {
      error: uploadError,
    } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(uploadedPath, fileBytes, {
        contentType: mimeType,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      console.error("Receipt file upload failed:", {
        message: uploadError.message,
      });

      return jsonResponse(
        {
          error:
            "We could not upload your receipt. Please try again.",
        },
        500,
        origin,
      );
    }

    // Register the uploaded proof and consume the one-time token.
    // This operation must not mark the order as paid.
    const {
      data: registrationResult,
      error: registrationError,
    } = await supabase.rpc("store_register_payment_proof", {
      p_token_hash: tokenHash,
      p_storage_path: uploadedPath,
      p_original_file_name: safeOriginalFileName(file.name),
      p_mime_type: mimeType,
      p_file_size_bytes: file.size,
      p_customer_note: customerNote || null,
    });

    if (registrationError) {
      console.error("Receipt registration failed:", {
        code: registrationError.code,
        message: registrationError.message,
      });

      const { error: removeError } = await supabase.storage
        .from(BUCKET_NAME)
        .remove([uploadedPath]);

      if (removeError) {
        console.error(
          "Unable to remove unregistered receipt file:",
          removeError.message,
        );
      } else {
        uploadedPath = null;
      }

      return jsonResponse(
        {
          error:
            "Your receipt was uploaded but could not be registered. Please try again or contact the store.",
        },
        500,
        origin,
      );
    }

    // Support RPCs that return a success object as well as void results.
    if (
      registrationResult &&
      typeof registrationResult === "object" &&
      "success" in registrationResult &&
      registrationResult.success === false
    ) {
      const { error: removeError } = await supabase.storage
        .from(BUCKET_NAME)
        .remove([uploadedPath]);

      if (removeError) {
        console.error(
          "Unable to remove unregistered receipt file:",
          removeError.message,
        );
      } else {
        uploadedPath = null;
      }

      return jsonResponse(
        {
          error:
            "Your receipt could not be registered. Please return to checkout and try again.",
        },
        409,
        origin,
      );
    }

    return jsonResponse(
      {
        success: true,
        message:
          "Your payment receipt has been submitted for review. Your order will remain unpaid until the transfer is verified.",
      },
      200,
      origin,
    );
  } catch (error) {
    console.error(
      "Unexpected payment-proof upload error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    // Do not expose internal exception details to customers.
    if (uploadedPath) {
      try {
        const { error: removeError } = await supabase.storage
          .from(BUCKET_NAME)
          .remove([uploadedPath]);

        if (removeError) {
          console.error(
            "Receipt cleanup failed:",
            removeError.message,
          );
        }
      } catch (cleanupError) {
        console.error(
          "Receipt cleanup threw an error:",
          cleanupError instanceof Error
            ? cleanupError.message
            : "Unknown error",
        );
      }
    }

    return jsonResponse(
      {
        error:
          "Something went wrong while submitting your receipt. Please try again.",
      },
      500,
      origin,
    );
  }
});
