export const MIN_DEAL_COIN_REDEMPTION = 1000;
export const MAX_DEAL_COIN_BOOKING_PERCENT = 20;
export const DEAL_COIN_VALUE_PER_COIN = 0.01;

export const calculateDealCoinRedemption = ({ payableAmount, requestedCoins } = {}) => {
  const payable = Number(payableAmount);
  const requested = Math.floor(Number(requestedCoins));
  if (!Number.isFinite(payable) || payable <= 0 || !Number.isFinite(requested) || requested < MIN_DEAL_COIN_REDEMPTION) {
    return { coins: 0, discountAmount: 0, reason: 'minimum_redemption_1000_coins_required' };
  }
  const maxDiscount = Math.round(payable * MAX_DEAL_COIN_BOOKING_PERCENT) / 100;
  const maxCoins = Math.floor(maxDiscount / DEAL_COIN_VALUE_PER_COIN);
  const coins = Math.min(requested, maxCoins);
  if (coins < MIN_DEAL_COIN_REDEMPTION) {
    return { coins: 0, discountAmount: 0, reason: 'booking_amount_below_minimum_or_20_percent_cap' };
  }
  return { coins, discountAmount: Math.round(coins * DEAL_COIN_VALUE_PER_COIN * 100) / 100 };
};
