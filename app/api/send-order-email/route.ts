import { NextRequest, NextResponse } from "next/server";
import {
  sendOrderConfirmationEmail,
  sendAdminOrderNotification,
} from "@/lib/notifications";

export async function POST(req: NextRequest) {
  try {
    const data = await req.json();

    // These two are independent — a customer with a bad/missing email
    // should never prevent the admin from being notified of a new
    // order, and vice versa. Settled separately so one failing doesn't
    // take the other down with it (that was the actual bug: chaining
    // these with sequential awaits meant the admin silently never
    // heard about ANY order where the customer's email failed).
    const [customerResult, adminResult] = await Promise.allSettled([
      sendOrderConfirmationEmail(data),
      sendAdminOrderNotification(data),
    ]);

    if (customerResult.status === "rejected") {
      console.error("Customer confirmation email failed:", customerResult.reason);
    }
    if (adminResult.status === "rejected") {
      console.error("Admin order notification failed:", adminResult.reason);
    }

    const bothFailed =
      customerResult.status === "rejected" && adminResult.status === "rejected";

    return NextResponse.json(
      {
        success: !bothFailed,
        customer:
          customerResult.status === "fulfilled"
            ? { success: true, result: customerResult.value }
            : { success: false, error: String(customerResult.reason) },
        admin:
          adminResult.status === "fulfilled"
            ? { success: true, result: adminResult.value }
            : { success: false, error: String(adminResult.reason) },
      },
      { status: bothFailed ? 500 : 200 }
    );
  } catch (error) {
    console.error("Order email route failed:", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : String(error),
      },
      {
        status: 500,
      }
    );
  }
}