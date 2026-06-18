// Pure pricing functions

function round2(x) {
  return Math.round(x * 100) / 100;
}

export function subtotal(items) {
  let sum = 0;
  for (const item of items) {
    sum += item.price * item.qty;
  }
  return round2(sum);
}

export function applyDiscount(amount, code) {
  let factor = 1;
  if (code === "SAVE10") factor = 0.9;
  else if (code === "HALF") factor = 0.5;
  return round2(amount * factor);
}

export function tax(amount, rate = 0.08) {
  return round2(amount * rate);
}

export function total(items, code) {
  const st = subtotal(items);
  const discounted = applyDiscount(st, code);
  const t = tax(discounted);
  return round2(discounted + t);
}