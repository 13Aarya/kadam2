import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

/** Shrinks the photo in the browser. Redrawing it also removes hidden data, such as where it was taken. */
async function prepare(file) {
  let image;
  try { image = await createImageBitmap(file); } catch { throw new Error('This file is not a photo the browser can read. Use a JPEG, PNG or WebP.'); }
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => { canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The photo could not be prepared.'))), 'image/jpeg', 0.84); });
}

export function Photos({ activity, mine }) {
  const queries = useQueryClient();
  const done = () => ['activity', 'activities', 'feed'].forEach((k) => queries.invalidateQueries({ queryKey: [k] }));
  const add = useMutation({
    mutationFn: async (files) => {
      for (const file of files) {
        const body = new FormData();
        body.append('photo', await prepare(file), 'photo.jpg');
        await api(`/activities/${activity.id}/photos`, { method: 'POST', body });
      }
    },
    onSettled: done,
  });
  const remove = useMutation({ mutationFn: (id) => api(`/activities/${activity.id}/photos/${id}`, { method: 'DELETE' }), onSettled: done });
  if (!mine && !activity.photos.length) return null;
  const room = 6 - activity.photos.length;
  return (
    <section className="mt-6" aria-label="Photos">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {activity.photos.map((p, i) => (
          <figure key={p.id} className="relative aspect-[4/3] overflow-hidden rounded-md bg-leaf">
            <a href={p.url} target="_blank" rel="noreferrer"><img src={p.url} alt={`Photo ${i + 1} from ${activity.title}`} loading="lazy" className="size-full object-cover" /></a>
            {mine && <button className="chip absolute bottom-2 right-2" disabled={remove.isPending} onClick={() => remove.mutate(p.id)}>Remove</button>}
          </figure>
        ))}
        {mine && room > 0 && (
          <label className="grid aspect-[4/3] cursor-pointer place-items-center rounded-md border-2 border-dashed border-[#8fa3a8] bg-white p-4 text-center font-semibold text-fern focus-within:outline-3 focus-within:outline-fern hover:border-monsoon">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" disabled={add.isPending} onChange={(e) => { add.mutate([...e.target.files].slice(0, room)); e.target.value = ''; }} />
            {add.isPending ? 'Adding…' : 'Add photos'}
          </label>
        )}
      </div>
      {(add.error || remove.error) && <p role="alert" className="mt-2 text-laterite">{(add.error || remove.error).message}</p>}
    </section>
  );
}
