/** Call lengths a creator can price. */
export const DURATION_OPTIONS = [
  { minutes: 5, label: '5 min', priceKey: 'price5min' as const },
  { minutes: 15, label: '15 min', priceKey: 'price10min' as const },
  { minutes: 30, label: '30 min', priceKey: 'price30min' as const },
  { minutes: 60, label: '1 hour', priceKey: 'price60min' as const },
];
