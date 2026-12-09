// Whole cents in, whole cents out. Halves round away from zero.
export function roundHalfAwayFromZero(value) {
  // Snap away floating-point noise (e.g. 33.49999999999999) before rounding.
  const snapped = Math.round(value * 1e6) / 1e6;
  return Math.sign(snapped) * Math.round(Math.abs(snapped));
}

export const toCents = (dollars) => roundHalfAwayFromZero(dollars * 100);
export const toDollars = (cents) => cents / 100;
