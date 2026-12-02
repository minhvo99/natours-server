export const tourImagesToUrls = (
   _doc: unknown,
   result: { imageCover?: string; images?: string[] },
) => {
   if (result.imageCover) {
      result.imageCover = `/img/tours/${encodeURIComponent(result.imageCover)}`;
   }
   if (result.images) {
      result.images = result.images.map(
         (image: string) => `/img/tours/${encodeURIComponent(image)}`,
      );
   }
   return result;
};
