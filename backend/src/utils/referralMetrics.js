export const countUniqueReferees = (rewards = []) => new Set(
  rewards.map((reward) => String(reward?.referee?._id || reward?.referee || '')).filter(Boolean)
).size;
