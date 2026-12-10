/** Shared limits for the upload UI, document worker and OCR entry point. */
export const MAX_CONTENT_FILE_MB=100;
export const MAX_CONTENT_FILE_BYTES=MAX_CONTENT_FILE_MB*1024*1024;
export const MAX_CONTENT_BATCH_BYTES=300*1024*1024;
export const MAX_CONTENT_FILES=10;
export function checkContentFileSize(bytes:number){
 if(bytes>MAX_CONTENT_FILE_BYTES)throw Error(`File exceeds ${MAX_CONTENT_FILE_MB} MB.`);
}
