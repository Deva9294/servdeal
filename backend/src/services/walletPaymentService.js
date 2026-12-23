const toMoney = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(Math.max(0, amount) * 100) / 100 : 0;
};

export const calculateWalletPaymentSplit = (advanceAmount, availableWallet) => {
  const advance = toMoney(advanceAmount);
  const walletPaidAmount = Math.round(Math.min(advance, toMoney(availableWallet)) * 100) / 100;
  const onlinePaidAmount = Math.round(Math.max(0, advance - walletPaidAmount) * 100) / 100;
  return { walletPaidAmount, onlinePaidAmount };
};
