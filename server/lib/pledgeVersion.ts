// PDR-0032: the pledge version, shared by the server and the page. The page
// sends the version it was built with, so a tab showing old wording can never
// sign a newer pledge. src/copy/pledgeVersion.test.ts fails if the wording in
// COPY_DICTIONARY §30 changes without a new version here.
export const PLEDGE_VERSION = '2026-12-13';
/** sha256 of the five commitments, as pledgeWordingDigest() computes them. */
export const PLEDGE_WORDING_SHA256 = '114f441f26dfd1f7cafa5201783ff1aed80394103778bfb38b26971ccbd7f646';
