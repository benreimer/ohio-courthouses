// Photos: made small on their way in, and read back one at a time to show.
import {useEffect, useState} from 'react';
import {photo} from '../state/store.ts';

export async function shrink(file: File): Promise<ArrayBuffer> {
  // a JPEG, 1600 pixels on its long side. This also drops where it was taken
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * s));
    c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', 0.82));
    if (!blob) throw new Error('This phone could not make the picture');
    return await blob.arrayBuffer();
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The address of a picture in memory, for as long as whatever shows it is on the screen. '' while
// it is being read, null if the phone doesn't have it.
export function usePicture(id: string): string | null {
  const [url, setUrl] = useState<string | null>('');
  useEffect(() => {
    let made = '';
    let left = false;
    photo(id)
      .then(p => {
        if (left) return;
        if (p) made = URL.createObjectURL(new Blob([p.data], {type: 'image/jpeg'}));
        setUrl(made || null);
      })
      .catch(() => {
        if (!left) setUrl(null);
      });
    return () => {
      left = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  return url;
}
