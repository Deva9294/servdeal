export const DEAL_COINS_PER_RUPEE = 0.1;
export const DEAL_COINS_PER_RUPEE_CREDIT = 100;

export const calculateDealCoins = (amount) => {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor((value + Number.EPSILON) * DEAL_COINS_PER_RUPEE);
};

export const dealCoinWalletValue = (coins) => Math.floor(Math.max(0, Number(coins) || 0)) / DEAL_COINS_PER_RUPEE_CREDIT;
