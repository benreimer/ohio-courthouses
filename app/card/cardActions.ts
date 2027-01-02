// What the card of a place can ask the rest of the app to do.
import type {MapsActions} from '../places/MapsMenu.tsx';
import type {PlaceId} from '../shared/ids.ts';
import type {Typing, Visit} from '../shared/types.ts';
export type CardActions = Typing &
  MapsActions & {
    // your visit as it is this moment, with any note still being typed.
    // Ask for this before changing it
    visitNow(id: PlaceId): Visit | null;
    // null removes it, and drop deletes photos
    save(id: PlaceId, visit: Visit | null, pictures?: {drop?: string[]}): Promise<boolean>;
    addPhotos(id: PlaceId, files: File[]): Promise<number>; // answers how many couldn't be read
    typeNote(id: PlaceId, text: string, saved: (text: string) => void): void;
    leaveNote(): void;
    close(): void;
  };
