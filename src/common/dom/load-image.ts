/** Loads an image, resolves with undefined when it can't be loaded. */
export const loadImage = (
  url: string,
  crossOrigin?: "anonymous" | "use-credentials"
): Promise<HTMLImageElement | undefined> =>
  new Promise((resolve) => {
    const image = new Image();
    if (crossOrigin) {
      image.crossOrigin = crossOrigin;
    }
    image.onload = () => resolve(image);
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
