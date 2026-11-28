# Creative portfolio gallery

The gallery uses 16 supplied originals kept in `design/gallery-originals` (not deployed). File names are generic because client work is confidential. The two website screenshots lead separate masonry compositions, with the branding boards and standalone logos shown at their native proportions.

The WebP files here are resized gallery derivatives. The manifest (`sources.json`) records the generic id, file name and dimensions of each derivative. Run `node scripts/prepare-creative-portfolio.mjs` from the project root to regenerate them. The script reads the originals and writes the derivatives without cropping or color grading.
