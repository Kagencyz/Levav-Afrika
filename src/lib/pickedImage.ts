// Reading a picture a member chose, on the phone, before it is sent.
/** <img> first: phones can read a large photo at a smaller size that way. A full bitmap of a 48-megapixel photo can make the browser reload the page. */
export async function decode(file: File): Promise<{ source: ImageBitmap | HTMLImageElement; done: () => void }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
    // The address stays valid until the picture is drawn: some browsers read the file only then.
    return { source: img, done: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, done: () => bitmap.close() };
  }
}

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The whole picture, small enough for mobile data and still readable. Making it again also drops the location a phone adds. */
export async function documentJpeg(file: File, side = 2000): Promise<string> {
  const { source, done } = await decode(file);
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height;
    const scale = Math.min(1, side / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d');
    if (!context || canvas.width === 0 || canvas.height === 0) throw new Error('no canvas');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((made) => (made ? resolve(made) : reject(new Error('encode'))), 'image/jpeg', 0.85));
    return await toBase64(blob);
  } finally {
    done();
  }
}
