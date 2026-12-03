export const dynamic = "force-dynamic";

import { client } from "@/lib/prisma";
import { NextRequest } from "next/server";
import crypto from "node:crypto";

export async function POST(req: NextRequest) {
  try {
    // Check if webhook secret is configured
    const webhookSecret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      console.error("LEMON_SQUEEZY_WEBHOOK_SECRET environment variable is not set");
      return Response.json({ message: "Webhook configuration error" }, { status: 500 });
    }

    const signatureHeader = req.headers.get("X-Signature");
    if (!signatureHeader || !/^[0-9a-f]+$/i.test(signatureHeader)) {
      return Response.json({ message: "Missing or invalid X-Signature header" }, { status: 401 });
    }

    const rawBody = await req.text();

    // Verify HMAC signature BEFORE parsing JSON or processing payload
    const digestHex = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const digest = Buffer.from(digestHex, "utf8");
    const signature = Buffer.from(signatureHeader.toLowerCase(), "utf8");

    if (digest.length !== signature.length || !crypto.timingSafeEqual(digest, signature)) {
      console.error("Invalid webhook signature");
      return Response.json({ message: "Invalid signature" }, { status: 401 });
    }

    let body: { meta?: { event_name?: string; custom_data?: { user_id?: string } } };
    try {
      body = JSON.parse(rawBody);
    } catch {
      return Response.json({ message: "Invalid JSON payload" }, { status: 400 });
    }

    const eventName = body?.meta?.event_name;
    console.log("Webhook received verified event:", eventName);

    // Check if this is a subscription-related event
    const validEvents = [
      "subscription_created",
      "subscription_updated",
      "subscription_cancelled",
      "subscription_resumed",
      "order_created",
      "order_refunded",
    ];

    if (!eventName || !validEvents.includes(eventName)) {
      return Response.json(
        { message: "Ignoring non-subscription event" },
        { status: 200 }
      );
    }

    // Extract user_id from custom_data
    const userId = body.meta?.custom_data?.user_id;
    if (!userId || typeof userId !== "string") {
      return Response.json(
        { message: "Missing user_id in custom_data" },
        { status: 400 }
      );
    }

    // For subscription_cancelled and order_refunded, deactivate subscription
    const subscriptionActive =
      eventName !== "subscription_cancelled" && eventName !== "order_refunded";

    const buyer = await client.user.update({
      where: {
        id: userId,
      },
      data: { subscription: subscriptionActive },
    });

    if (!buyer) {
      return Response.json(
        { message: "User not found" },
        { status: 404 }
      );
    }

    console.log(`Successfully updated subscription for user ${userId} to ${subscriptionActive}`);
    return Response.json(
      { data: { userId, subscriptionActive } },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error in webhook POST handler:", error);
    return Response.json({ message: "Internal Server Error" }, { status: 500 });
  }
}