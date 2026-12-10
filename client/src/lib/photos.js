import { PHOTOS, photoPage, remotePhoto } from '@shared/photos.js';
import saved from '../data/localPhotos.json';

const local = new Set(saved);
export const photoUrl = (key) => (local.has(key) ? `/photos/${key}.jpg` : remotePhoto(key));
export { PHOTOS, photoPage };
