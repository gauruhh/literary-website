import "server-only";

/** Server-only entry to the image pipeline (sharp never reaches a browser bundle). */
export { checkImage, deriveImages, makeAvatar, sha256Hex, variantWidths } from "./image-core";
export type { DerivedImage, ImageCheck } from "./image-core";
