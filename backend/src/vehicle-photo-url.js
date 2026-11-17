import { createHash } from 'node:crypto';
export const storedVehiclePhoto = /^vehicles\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(?:jpg|png|webp)$/;
export function vehiclePhotoUrl(vehicleId, image) {
  if (typeof image !== 'string' || !storedVehiclePhoto.test(image)) return image;
  const version = createHash('sha256').update(image).digest('hex').slice(0, 12);
  return `/vehicles/${encodeURIComponent(vehicleId)}/photo?v=${version}`;
}
