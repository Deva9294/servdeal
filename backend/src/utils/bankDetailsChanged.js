const normalize = (value) => String(value || '').trim();

export const hasBankDestinationChanged = (current = {}, incoming = {}) => {
  const fields = ['accountName', 'ifsc', 'upiId'];
  for (const field of fields) {
    if (incoming[field] === undefined) continue;
    const before = normalize(current[field]);
    const after = normalize(incoming[field]);
    if (field === 'ifsc') {
      if (before.toUpperCase() !== after.toUpperCase()) return true;
    } else if (before !== after) {
      return true;
    }
  }

  const submittedAccountNumber = normalize(incoming.accountNumber).replace(/\\s/g, '');
  if (submittedAccountNumber && submittedAccountNumber !== normalize(current.accountNumber).replace(/\\s/g, '')) {
    return true;
  }
  return false;
};
