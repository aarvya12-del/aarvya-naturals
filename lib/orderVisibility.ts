// Test orders placed before the store went live for staff are hidden
// from the admin Dashboard and Orders page. Old orders are shown only if
// they were Delivered (real orders). Every order placed after the cutoff
// shows normally at every stage (Pending, Shipped, Cancelled, etc.).
const TEST_ORDER_CUTOFF = new Date("2026-12-14T00:00:00+05:30");

type VisibleCheck = {
  orderStatus?: string;
  createdAt?: { toDate: () => Date };
};

export function isVisibleOrder(o: VisibleCheck): boolean {
  if (o.orderStatus === "Delivered") return true;
  const created = o.createdAt?.toDate?.();
  return !!created && created >= TEST_ORDER_CUTOFF;
}
