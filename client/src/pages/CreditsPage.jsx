import { sportLabel } from '@shared/sports.js';
import { PHOTOS, photoPage, photoUrl } from '../lib/photos.js';

const NAMES = { hero: 'Home page, sunrise', dusk: 'Home page, dusk' };
const LICENCES = { 'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/', 'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/', 'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/' };

export function CreditsPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-4xl wide">Photo credits</h1>
      <p className="mt-3 max-w-[62ch] text-lg">Thank you to the photographers who share their work on Wikimedia Commons. Photos are resized and cropped to fit. The people in them have no connection to Kadam.</p>
      <ul className="mt-8 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {Object.entries(PHOTOS).map(([key, p]) => (
          <li key={key} className="flex items-center gap-4"><img src={photoUrl(key)} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded-md bg-leaf object-cover" />
            <div className="min-w-0 text-sm"><p className="font-bold">{NAMES[key] ?? sportLabel(key)}</p><p className="truncate">{p.author}</p><p><a className="link" href={photoPage(key)} target="_blank" rel="noreferrer">Original</a>, {LICENCES[p.licence] ? <a className="link" href={LICENCES[p.licence]} target="_blank" rel="noreferrer">{p.licence}</a> : p.licence}</p></div></li>
        ))}
      </ul>
    </div>
  );
}
