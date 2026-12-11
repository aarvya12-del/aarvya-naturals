"use client";

import { useState } from "react";
import { arrayUnion } from "firebase/firestore";
import { updateOrderEverywhere } from "@/lib/orderStatus";
import {
  WHATSAPP_MESSAGE_LABELS,
  buildWhatsAppLink,
  buildWhatsAppMessage,
  defaultKindForStatus,
  toWhatsAppNumber,
  type WhatsAppMessageKind,
  type WhatsAppOrder,
} from "@/lib/whatsappMessages";

type Props = {
  order: WhatsAppOrder & {
    userId: string;
    orderStatus?: string;
    whatsappSent?: string[];
  };
  /** Lets the parent page keep its copy of the order in sync. */
  onSent?: (kind: WhatsAppMessageKind) => void;
};

/**
 * One-tap WhatsApp update for the customer. Picks the right message
 * for the order's current status, lets the admin tweak the wording,
 * then opens WhatsApp with it typed in — the admin just taps Send.
 *
 * Also records which updates were sent (order.whatsappSent), so the
 * admin can see at a glance whether this customer was already told.
 */
export default function WhatsAppUpdateCard({ order, onSent }: Props) {
  // The admin's own picks, each remembered together with what it was
  // picked for. When the status changes (dropdown or tracking save)
  // the old pick no longer applies, so the card jumps to the matching
  // message and the admin is one tap away from telling the customer.
  const [pickedKind, setPickedKind] = useState<{
    status: string | undefined;
    kind: WhatsAppMessageKind;
  } | null>(null);

  const kind: WhatsAppMessageKind =
    pickedKind && pickedKind.status === order.orderStatus
      ? pickedKind.kind
      : defaultKindForStatus(order.orderStatus);

  const defaultMessage = buildWhatsAppMessage(kind, order);

  // A hand-edited message is only kept while the default text it was
  // based on is unchanged, e.g. a newly saved tracking number gives a
  // fresh default.
  const [editedMessage, setEditedMessage] = useState<{
    basedOn: string;
    text: string;
  } | null>(null);

  const edited = editedMessage !== null && editedMessage.basedOn === defaultMessage;
  const message = edited ? editedMessage.text : defaultMessage;

  function setKind(next: WhatsAppMessageKind) {
    setPickedKind({ status: order.orderStatus, kind: next });
    setEditedMessage(null);
  }

  const number = toWhatsAppNumber(order.customer?.mobile);
  const alreadySent = (order.whatsappSent ?? []).includes(kind);

  function send() {
    if (!number) return;

    // Open WhatsApp first and synchronously, so mobile browsers don't
    // treat it as a blocked popup.
    window.open(buildWhatsAppLink(number, message), "_blank", "noopener,noreferrer");

    // Recording the send is a nice-to-have; never block on it.
    updateOrderEverywhere(order.id, order.userId, {
      whatsappSent: arrayUnion(kind),
    })
      .then(() => onSent?.(kind))
      .catch((err) => console.error("Failed to record WhatsApp send:", err));
  }

  const missingTracking =
    kind === "shipped" && !order.tracking?.trackingNumber;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-gray-800">💬 WhatsApp Update</h2>

      {!number ? (
        <p className="mt-3 text-sm text-red-600">
          This customer&apos;s mobile number ({order.customer?.mobile || "none"})
          doesn&apos;t look like a valid Indian mobile, so WhatsApp can&apos;t be
          opened. Call them or check the number.
        </p>
      ) : (
        <>
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as WhatsAppMessageKind)}
            className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800"
          >
            {(Object.keys(WHATSAPP_MESSAGE_LABELS) as WhatsAppMessageKind[]).map((k) => (
              <option key={k} value={k}>
                {WHATSAPP_MESSAGE_LABELS[k]}
                {(order.whatsappSent ?? []).includes(k) ? "  ✓ sent" : ""}
              </option>
            ))}
          </select>

          {missingTracking && (
            <p className="mt-2 text-xs font-medium text-amber-600">
              ⚠️ No tracking number saved yet — fill in Shipment Tracking first
              so the customer gets it.
            </p>
          )}

          <textarea
            value={message}
            onChange={(e) =>
              setEditedMessage({ basedOn: defaultMessage, text: e.target.value })
            }
            rows={9}
            className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700"
          />

          {edited && (
            <button
              type="button"
              onClick={() => setEditedMessage(null)}
              className="mt-1 text-xs font-medium text-gray-500 underline"
            >
              Reset to default message
            </button>
          )}

          <button
            type="button"
            onClick={send}
            disabled={!message.trim()}
            className="mt-3 w-full rounded-full bg-[#25D366] py-2.5 text-sm font-semibold text-white transition hover:bg-[#1ebe5d] disabled:opacity-50"
          >
            {alreadySent ? "Send again on WhatsApp" : "Send on WhatsApp"}
          </button>

          <p className="mt-2 text-xs text-gray-500">
            Opens WhatsApp with this message typed in — just tap Send.
            {alreadySent && " ✓ You've already sent this update for this order."}
          </p>
        </>
      )}
    </div>
  );
}
