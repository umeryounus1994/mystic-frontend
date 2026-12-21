const PDFJS_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export function isJpegOrPng(file: File): boolean {
  const name = (file?.name || '').toLowerCase();
  return file?.type === 'image/jpeg' || file?.type === 'image/png' || /\.(jpe?g|png)$/.test(name);
}

export function isPdf(file: File): boolean {
  const name = (file?.name || '').toLowerCase();
  return file?.type === 'application/pdf' || name.endsWith('.pdf');
}

export function isVideo(file: File): boolean {
  const name = (file?.name || '').toLowerCase();
  return (file?.type || '').startsWith('video/') || name.endsWith('.mp4');
}

export function readImageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
      URL.revokeObjectURL(url);
      resolve(size);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read image size'));
    };
    img.src = url;
  });
}

export async function assertMinWidth(file: File, minWidth = 1200): Promise<string | null> {
  if (!isJpegOrPng(file)) {
    return null;
  }
  const size = await readImageSize(file);
  if (size.width < minWidth) {
    return `Picture must be at least ${minWidth} px wide`;
  }
  return null;
}

export async function assertGroupImage(file: File): Promise<string | null> {
  if (!isJpegOrPng(file)) {
    return 'Group image must be JPG or PNG';
  }
  const size = await readImageSize(file);
  if (size.width < 1200 || size.height < 630) {
    return 'Group image must be at least 1200 × 630 px';
  }
  return null;
}

function loadPdfJs(): Promise<any> {
  const existing = (window as any).pdfjsLib;
  if (existing) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PDFJS_SRC;
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (!lib) {
        reject(new Error('PDF preview library failed to load'));
        return;
      }
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      resolve(lib);
    };
    script.onerror = () => reject(new Error('PDF preview library failed to load'));
    document.head.appendChild(script);
  });
}

export async function generatePdfPreview(file: File): Promise<File> {
  const pdfjsLib = await loadPdfJs();
  const data = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.max(1.5, 1200 / Math.max(base.width, 1));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Could not create PDF preview');
  }
  await page.render({ canvasContext: context, viewport }).promise;
  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Could not create PDF preview'));
      }
    }, 'image/png');
  });
  const baseName = (file.name || 'reward').replace(/\.pdf$/i, '');
  return new File([blob], `${baseName}-preview.png`, { type: 'image/png' });
}
