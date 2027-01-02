// Hands a finished file over: the share sheet on a phone, a download anywhere else.
export type Handed = 'made' | 'cancelled' | 'tap again';
// again: the phone turned down the tap before this one. Only then is the file downloaded instead,
// because a download nobody asked for would count as saved.
export async function hand(file: File, again: boolean): Promise<Handed> {
  if (
    /iPhone|iPad|iPod|Macintosh|Android/.test(navigator.userAgent) &&
    navigator.canShare?.({files: [file]})
  ) {
    try {
      await navigator.share({files: [file]});
      return 'made';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
      // most often, making the file took so long that the phone wants a fresh tap
      if (!again) return 'tap again';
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
