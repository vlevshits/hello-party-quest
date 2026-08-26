/**
 * Client-side Image Optimization Utility
 * Resizes large photos to max display bounds (1080p) and compresses to optimized JPEG,
 * preventing memory crashes and storage quota overflow.
 */

export interface OptimizedImageResult {
  imageUrl: string;
  title: string;
}

/**
 * Optimizes a single image file by downscaling to max dimensions and compressing to JPEG.
 * @param file The image File or Blob
 * @param maxDimension Max width or height in pixels (default 1920)
 * @param quality JPEG compression quality from 0 to 1 (default 0.85)
 */
export async function optimizeImageFile(
  file: File | Blob,
  maxDimension = 1920,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    // If it's an SVG, data URL or already tiny, we can read directly
    if (file.type === "image/svg+xml") {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;

      // Scale down if exceeding maxDimension
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        // Fallback to FileReader if canvas context fails
        const fallbackReader = new FileReader();
        fallbackReader.onload = () => resolve(fallbackReader.result as string);
        fallbackReader.onerror = reject;
        fallbackReader.readAsDataURL(file);
        return;
      }

      // Smooth scaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, width, height);

      try {
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      // Fallback
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(err);
      reader.readAsDataURL(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Optimizes a list of image files in parallel with concurrency throttling and progress updates.
 */
export async function optimizeImageFiles(
  files: FileList | File[],
  onProgress?: (processed: number, total: number) => void
): Promise<OptimizedImageResult[]> {
  const fileArray = Array.from(files);
  const total = fileArray.length;
  let processedCount = 0;

  const results: OptimizedImageResult[] = [];

  // Process files in batches to avoid overwhelming memory on mobile/low-spec devices
  const BATCH_SIZE = 3;
  for (let i = 0; i < fileArray.length; i += BATCH_SIZE) {
    const batch = fileArray.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (file) => {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, "").trim();
        const optimizedDataUrl = await optimizeImageFile(file);
        processedCount++;
        onProgress?.(processedCount, total);
        return {
          imageUrl: optimizedDataUrl,
          title: cleanTitle
        };
      })
    );
    results.push(...batchResults);
  }

  return results;
}
