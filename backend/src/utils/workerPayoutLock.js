export const workerPayoutRequestFilter = (walletId, amount) => ({
  _id: walletId,
  balance: { $gte: amount },
  $or: [
    { workerPayoutPendingId: null },
    { workerPayoutPendingId: { $exists: false } },
  ],
});

export const workerPayoutFinalizeFilter = (walletId, payoutId, amount) => ({
  _id: walletId,
  pendingBalance: { $gte: amount },
  $or: [
    { workerPayoutPendingId: payoutId },
    { workerPayoutPendingId: null },
    { workerPayoutPendingId: { $exists: false } },
  ],
});
