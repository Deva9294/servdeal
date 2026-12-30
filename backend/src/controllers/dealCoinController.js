import DealCoinTransaction from '../models/DealCoinTransaction.js';
import { catchAsync } from '../utils/catchAsync.js';
import { dealCoinWalletValue } from '../utils/dealCoinRules.js';

export const getMyDealCoins = catchAsync(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const filter = { user: req.user._id, status: 'success' };
  const [summary, transactions, total] = await Promise.all([
    DealCoinTransaction.aggregate([
      { $match: filter },
      { $group: { _id: null, totalCoins: { $sum: { $cond: [{ $eq: ['$type', 'debit'] }, { $multiply: ['$coins', -1] }, '$coins'] } }, transactions: { $sum: 1 } } },
    ]),
    DealCoinTransaction.find(filter).populate('booking', 'bookingId category createdAt')
      .sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit).lean(),
    DealCoinTransaction.countDocuments(filter),
  ]);
  const totalCoins = Math.max(0, Number(summary[0]?.totalCoins || 0));
  res.json({
    success: true,
    data: {
      totalCoins,
      walletCreditValue: dealCoinWalletValue(totalCoins),
      coinsPer100Rupees: 10,
      walletConversion: '100 Deal Coins = ₹1',
      transactions,
      total,
      page: safePage,
      limit: safeLimit,
    },
  });
});
