/** Public contact address, set per deployment. Null when unset: no surface
 *  may then promise that Levav can be contacted (PDR-0025). */
export const CONTACT_EMAIL: string | null = import.meta.env.VITE_CONTACT_EMAIL?.trim() || null;
