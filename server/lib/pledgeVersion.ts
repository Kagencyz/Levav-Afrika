// PDR-0032: the pledge version, shared by the server and the page. The page
// sends the version it was built with, so a tab showing old wording can never
// sign a newer pledge. src/copy/pledgeVersion.test.ts fails if the wording in
// COPY_DICTIONARY §30 changes without a new version here.
export const PLEDGE_VERSION = '2026-12-13.2';
/** sha256 of the five commitments, as pledgeWordingDigest() computes them. */
export const PLEDGE_WORDING_SHA256 = '29d167e3c4d83e18cdb72e36ccda9ec1280d6f93ce81b7c020ac23a4a4fe8cda';
