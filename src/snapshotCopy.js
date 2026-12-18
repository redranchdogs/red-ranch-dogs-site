// Litter-wide confirmations cannot stand in for individual listing matches.
export function withoutStaticAvailability(litter) {
  if (!/current/i.test(litter.status)) return litter;
  return {
    ...litter,
    litterAvailabilityConfirmed: false,
    availabilityNote: "",
    availabilitySummary: `Follow the latest updates for ${litter.name}.`
  };
}
