const files = import.meta.glob('./*.{png,svg,webp,jpg}', { eager: true, query: '?url', import: 'default' });
const find = (name) => Object.entries(files).find(([path]) => path.startsWith(`./${name}.`))?.[1] ?? null;

export const logoUrl = find('logo') ?? '/stone.svg';
export const companionUrl = find('companion');
export const faceUrl = find('face') ?? companionUrl;
/** wave, think, rest or celebrate. Falls back to the main picture. */
export const pose = (name) => find(name) ?? companionUrl;
