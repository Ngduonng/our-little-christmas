import { getDownloadURL, ref, uploadBytesResumable, type UploadTask } from 'firebase/storage';
import { requireFirebaseStorage } from './firebase';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function startCoupleImageUpload(
  file: File,
  coupleId: string,
  uid: string,
  visibility: 'shared' | 'private' = 'shared'
): UploadTask {
  if (!IMAGE_EXTENSIONS[file.type]) {
    throw new Error('Choose a JPG, PNG, or WebP image.');
  }
  if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
    throw new Error('Images must be smaller than 5 MB.');
  }
  const storage = requireFirebaseStorage();
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const path = `couples/${coupleId}/images/${visibility}/${uid}/${id}.${IMAGE_EXTENSIONS[file.type]}`;
  return uploadBytesResumable(ref(storage, path), file, { contentType: file.type });
}

export async function coupleImageDownloadUrl(task: UploadTask): Promise<string> {
  const snapshot = await task;
  return getDownloadURL(snapshot.ref);
}
