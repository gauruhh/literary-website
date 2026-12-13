/**
 * The database's explanations for refusing to publish a figure (migration 16, FR-07). They
 * name the image by its position only, so they are shown to the author as written; any other
 * 22023 message keeps the generic text.
 */
export const FIGURE_PUBLISH_REFUSAL =
  /^Image [0-9]{1,5} (has no image chosen|is not an image of this work|needs alternative text, or must be marked decorative|is marked decorative, so its alternative text must be empty)\.$/;
