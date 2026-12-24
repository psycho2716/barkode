/**
 * The walk-in form and the customer screen are two windows of one browser. They talk over a BroadcastChannel,
 * so what a passenger types stays on this computer until staff issue the tickets. The staff form holds the
 * truth; the customer screen only sends edits to it.
 */
export const CUSTOMER_FIELDS = ["fullName", "address", "age", "contactNumber"] as const;
export type CustomerField = (typeof CUSTOMER_FIELDS)[number];
export type CustomerPassenger = { key: string } & Record<CustomerField, string>;

export type ToCustomer =
  | { type: "state"; trip: string; total: string; passengers: CustomerPassenger[] }
  | { type: "issued"; passengers: number }
  | { type: "closed" };

export type ToStaff =
  | { type: "hello" }
  | { type: "edit"; key: string; field: CustomerField; value: string }
  | { type: "add" };

export const channelName = (companyId: string) => `barkode-walkin:${companyId}`;
export const MAX_PASSENGERS = 10;
