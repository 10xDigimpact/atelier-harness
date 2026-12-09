const SYMBOLS = { USD: '$', NGN: '₦', KES: 'KSh ' };

// Shows an amount to a person, for example "$12.50", "₦1,234.50" or "KSh 1,234.50".
export function formatMoney(amount, currency = 'USD') {
  if (!Object.hasOwn(SYMBOLS, currency)) throw new RangeError(`Unsupported currency: ${currency}`);
  const [whole, cents] = Math.abs(amount).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${amount < 0 ? '-' : ''}${SYMBOLS[currency]}${grouped}.${cents}`;
}
