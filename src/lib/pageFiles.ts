import { Directory, Paths } from 'expo-file-system';
import { Image } from 'expo-image';

import { draft } from '@/scan/draft';

/** Where the camera, the pickers and the resizer leave their working copies. */
const COPIES = ['Camera', 'DocumentPicker', 'ImageManipulator', 'ImagePicker'];

/** iOS hands a picked file over through "tmp/<app id>-Inbox", and leaves its own copy there. */
export function clearInbox(): void {
  try {
    const tmp = new Directory(Paths.document.parentDirectory, 'tmp');
    if (!tmp.exists) return; // Android has no such folder.
    for (const entry of tmp.list()) if (entry instanceof Directory && entry.name.endsWith('-Inbox')) entry.delete();
  } catch {
    // iOS empties this folder itself in time.
  }
}

/** Forgets every page on the phone: pictures shown, files picked, and a scan not yet sent. */
export async function clearPageFiles(): Promise<void> {
  draft.clear();
  for (const name of COPIES) {
    try {
      const dir = new Directory(Paths.cache, name);
      if (dir.exists) dir.delete();
    } catch {
      // One stubborn folder must not keep the others.
    }
  }
  clearInbox();
  await Promise.all([Image.clearDiskCache(), Image.clearMemoryCache()]);
}
