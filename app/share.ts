// Hands a finished file over: the share sheet on a phone, a download anywhere else.
export type Handed = 'made' | 'cancelled' | 'tap again';
export async function hand(file: File, again: boolean): Promise<Handed> {
  // again: this is already the second tap, so don't ask for a third
  if (
    /iPhone|iPad|iPod|Macintosh|Android/.test(navigator.userAgent) &&
    navigator.canShare?.({files: [file]})
  ) {
    try {
      await navigator.share({files: [file]});
      return 'made';
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === 'AbortError') return 'cancelled';
      // making the file took so long that the phone wants a fresh tap
      if (name === 'NotAllowedError' && !again) return 'tap again';
    }
  }
  const a = document.createElement('a');
  const url = URL.createObjectURL(file);
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'made';
}
