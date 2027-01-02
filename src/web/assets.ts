/** Bilderna som renderats av `npm run build:art3d`. */
const urls = import.meta.glob('../../assets/art3d/*.webp', { eager: true, query: '?url', import: 'default' });

const images = new Map<string, HTMLImageElement>();
for (const [path, url] of Object.entries(urls)) {
  const image = new Image();
  image.src = url as string;
  images.set(path.split('/').pop()!.replace('.webp', ''), image);
}

/** Bilden, eller null medan den fortfarande laddas. */
export function image(name: string): HTMLImageElement | null {
  const found = images.get(name);
  if (!found) throw new Error(`Bilden ${name} saknas`);
  return found.complete && found.naturalWidth > 0 ? found : null;
}
