export function isGiftBoxVisible(environment: object): boolean {
  const features = 'features' in environment ? environment.features : undefined;
  if (typeof features !== 'object' || features === null || !('giftBox' in features)) return true;
  return features.giftBox !== false;
}
