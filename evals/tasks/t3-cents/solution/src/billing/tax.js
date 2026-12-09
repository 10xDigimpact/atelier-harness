import { roundHalfAwayFromZero, toCents, toDollars } from './money.js';

// Tax in whole cents on an amount in whole cents.
export function taxCents(amountCents, rate) {
  return roundHalfAwayFromZero(amountCents * rate);
}

// Tax on an amount in dollars at a rate such as 0.075 for 7.5%, rounded to the cent.
export function taxFor(amount, rate) {
  return toDollars(taxCents(toCents(amount), rate));
}
