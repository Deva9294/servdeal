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

/** Stable ledger identity for the one wallet advance debit allowed per booking. */
export const getBookingWalletDebitTransactionId = (bookingId) => {
  const id = String(bookingId || '').trim();
  if (!id || id.length > 128) throw new Error('A valid booking ID is required for a wallet debit.');
  return `BOOKING-WALLET-DEBIT-${id}`;
};

/** Compare currency amounts at paise precision to avoid floating-point mismatches. */
export const isSameWalletDebitAmount = (existingAmount, requestedAmount) => {
  const existing = Number(existingAmount);
  const requested = Number(requestedAmount);
  return Number.isFinite(existing)
    && Number.isFinite(requested)
    && Math.round(existing * 100) === Math.round(requested * 100);
};
