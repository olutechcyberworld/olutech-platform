/** Plain sentences for every refusal the editor can show. Keyed by error code. */
export const PIPELINE_MESSAGE: Record<string, string> = {
  bad_type: "Only JPEG, PNG or WebP pictures can be uploaded.",
  too_big: "That file is too large. The limit is 12 MiB.",
  invalid: "That request was not valid. Reload the page and try again.",
  not_found: "That project or file could not be found. Reload the page and try again.",
  too_many: "This project already has the maximum number of pictures.",
  no_video: "Add the video link first, then upload its poster picture.",
  type: "That file is not a JPEG, PNG or WebP picture.",
  corrupt: "That picture could not be read. Try exporting it again.",
  nothing_to_show: "Add at least one picture or a video before publishing.",
  missing_master: "A picture's private file is missing. Remove that picture and upload it again.",
  not_synced: "Some public copies were not ready. Run it again.",
  refused: "The database refused to publish: the client has not granted display consent for this project.",
  published: "Withdraw the project from the site before deleting it.",
  too_many_pixels: "That picture has too many pixels. Reduce it to 40 megapixels or less.",
  animated: "Animated pictures are not accepted.",
  storage: "Storage did not accept the file. Try again in a moment.",
  database: "The picture was processed but could not be recorded. Try again.",
  upload: "The upload to storage failed. Check your connection and try again.",
};

export function messageFor(code: string | undefined): string {
  return (code && PIPELINE_MESSAGE[code]) || "Something went wrong. Try again in a moment.";
}

export const FLASH_DONE: Record<string, string> = {
  created: "Project created. Add its pictures below.",
  saved: "Changes saved.",
  video: "Video link added. You can now upload its poster picture.",
  media: "Picture details updated.",
  removed: "Removed.",
  withdrawn: "Withdrawn. The project is hidden and its public copies are deleted.",
  withdrawn_leftovers:
    "Withdrawn and hidden. A public copy could not be deleted and will be removed by the scheduled cleanup.",
  removed_leftovers:
    "Removed from the project, but a stored file could not be deleted. It stays hidden and is cleaned up later.",
};

export const FLASH_ERROR: Record<string, string> = {
  invalid: "Check the values and try again.",
  failed: "That did not work. Try again in a moment; if it keeps happening, check the server log.",
  not_found: "That project or file could not be found.",
  video_invalid: "Paste a youtube.com or youtu.be link.",
  is_published: "Withdraw the project from the site before deleting it.",
  video_exists: "This project already has a video. Remove it first to add another.",
};

/** Shown on the project list after a delete. */
export const LIST_DONE: Record<string, string> = {
  deleted: "Project deleted, with its pictures.",
  deleted_leftovers: "Project deleted. A stored file could not be removed and will be cleaned up later.",
};
