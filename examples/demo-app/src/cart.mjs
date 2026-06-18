// Cart module — depends on pricing

import { subtotal, total } from "./pricing.mjs";

export function summarize(cart) {
  const { items, code } = cart;
  return {
    count: items.length,
    subtotal: subtotal(items),
    total: total(items, code),
  };
}