/** All mandatory gates must be evidenced before comparing eligible bids. */
export function assessBid(requirements, hourlyRate, teamSize, hours, fixedCost, quote) {
  if (!requirements.length || requirements.some(value => !['verified', 'missing', 'unknown'].includes(value))) {
    throw new RangeError('Check every mandatory requirement.');
  }
  if (![hourlyRate, teamSize, hours, fixedCost, quote].every(Number.isSafeInteger) ||
      hourlyRate < 0 || hours < 1 || teamSize < 1 || fixedCost < 0 || quote <= 0) {
    throw new RangeError('Check the team size, whole hours and EUR amounts.');
  }
  const cost = hourlyRate * teamSize * hours + fixedCost;
  if (!Number.isSafeInteger(cost)) throw new RangeError('Amount exceeds calculation limit.');
  const profit = quote - cost;
  return {eligible: requirements.every(value => value === 'verified'), cost, profit, margin: profit / quote};
}
