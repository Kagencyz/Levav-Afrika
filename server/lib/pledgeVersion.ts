// PDR-0032: the pledge version, shared by the server and the page. The page
// sends the version it was built with, so a tab showing old wording can never
// sign a newer pledge. src/copy/pledgeVersion.test.ts fails if the wording in
// COPY_DICTIONARY §30 changes without a new version here.
export const PLEDGE_VERSION = '2026-12-13.3';
/** sha256 of every line of the pledge's wording (54 keys), as pledgeWordingDigest() computes them. */
export const PLEDGE_WORDING_SHA256 = 'ffecf7006475dd38d0e4f77993aa62178b5a449c69b0da7d6cf1da69e5ed3c10';
