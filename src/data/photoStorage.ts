const database = "abulogi.photos";
const storeName = "pictures";

// Open per operation and release the connection promptly, including in Safari
// tabs that may go to sleep. A request succeeding does not mean the write committed.
function transaction<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction(storeName, mode);
        const result = request(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(result.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export const photoStorage = {
  add: (id: string, blob: Blob) => transaction("readwrite", store => store.add(blob, id)),
  get: (id: string) => transaction<Blob | undefined>("readonly", store => store.get(id)),
  remove: (id: string) => transaction("readwrite", store => store.delete(id)),
  clear: () => transaction("readwrite", store => store.clear()),
};

/** Re-encoding pixels discards EXIF, including GPS. Use an image element so
 * Safari can decode its native camera formats and apply their orientation. */
export async function photoJpeg(file: File) {
  if (!file.type.startsWith("image/") || !file.size) throw new Error("image");
  const image = new Image();
  const url = URL.createObjectURL(file);
  const canvas = document.createElement("canvas");
  try {
    image.src = url;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height) throw new Error("image");
    const scale = Math.min(1, 1280 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob?.size ? resolve(blob) : reject(new Error("image")), "image/jpeg", 0.75);
    });
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}

/** Never publish metadata before the file exists. The parcel or session may
 * have changed in another tab while we were writing the file. */
export async function storePhoto(id: string, blob: Blob, attach: () => boolean) {
  await photoStorage.add(id, blob);
  let attached = false;
  try {
    attached = attach();
    return attached;
  } finally {
    if (!attached) await photoStorage.remove(id);
  }
}
