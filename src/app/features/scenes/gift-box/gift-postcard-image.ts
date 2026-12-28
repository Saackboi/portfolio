export async function loadPostcardImage(document: Document, src: string, alt: string): Promise<HTMLImageElement> {
  const image = document.createElement('img');
  image.alt = alt;
  image.draggable = false;
  image.src = src;
  await image.decode();
  return image;
}
