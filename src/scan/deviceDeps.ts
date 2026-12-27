/** The phone side of uploading: resize, read bytes, hash, PUT. */
import { fetch } from 'expo/fetch';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { clearInbox } from '@/lib/pageFiles';

import { toHex, type PdfDeps, type UploadDeps } from './upload';

/**
 * Long edge in pixels. A phone photo is ~4000px; 2000px keeps small slide
 * text readable for the model at a quarter of the upload.
 */
const MAX_EDGE = 2000;
const JPEG_QUALITY = 0.8;

export const deviceUploadDeps: UploadDeps & PdfDeps = {
  async prepare(uri) {
    const ctx = ImageManipulator.manipulate(uri);
    const probe = await ctx.renderAsync();
    const landscape = probe.width >= probe.height;
    const long = Math.max(probe.width, probe.height);
    const ref =
      long > MAX_EDGE
        ? await ImageManipulator.manipulate(uri)
            .resize(landscape ? { width: MAX_EDGE, height: null } : { width: null, height: MAX_EDGE })
            .renderAsync()
        : probe;
    const saved = await ref.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY });
    const bytes = await new File(saved.uri).bytes();
    return { uri: saved.uri, bytes };
  },
  async sha256(bytes) {
    return toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
  },
  async put(url, fileUri, contentType) {
    // expo/fetch accepts a File as the body.
    const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: new File(fileUri) });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
  },
  pdfForm(uri) {
    const form = new FormData();
    // Expo's fetch sends a File in a form as the file itself.
    form.append('file', new File(uri) as unknown as Blob);
    return form;
  },
  discard(uri) {
    try {
      new File(uri).delete();
    } catch {
      // Only tidying: signing out clears the folder too (lib/pageFiles).
    }
    clearInbox();
  },
};
