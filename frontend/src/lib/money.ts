const AMOUNT = /^-?\d+(\.\d{1,2})?$/;

const czkFormat = new Intl.NumberFormat("cs-CZ", {
  style: "currency",
  currency: "CZK",
});

export function toCents(amount: string): bigint {
  if (!AMOUNT.test(amount)) {
    throw new Error(`Invalid money amount: ${amount}`);
  }
  const negative = amount.startsWith("-");
  const [whole, frac = ""] = amount.replace("-", "").split(".");
  const cents = BigInt(whole) * BigInt(100) + BigInt((frac + "00").slice(0, 2));
  return negative ? -cents : cents;
}

export function centsToAmount(cents: bigint): string {
  const negative = cents < BigInt(0);
  const abs = negative ? -cents : cents;
  const whole = abs / BigInt(100);
  const frac = (abs % BigInt(100)).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function addAmounts(a: string, b: string): string {
  return centsToAmount(toCents(a) + toCents(b));
}

export function subtractAmounts(a: string, b: string): string {
  return centsToAmount(toCents(a) - toCents(b));
}

export function compareAmounts(a: string, b: string): number {
  const ac = toCents(a);
  const bc = toCents(b);
  if (ac < bc) return -1;
  if (ac > bc) return 1;
  return 0;
}

export function formatCzk(amount: string): string {
  const cents = toCents(amount);
  const abs = cents < BigInt(0) ? -cents : cents;
  if (abs > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(`Amount cents exceed safe integer: ${amount}`);
  }
  return czkFormat.format(Number(cents) / 100);
}