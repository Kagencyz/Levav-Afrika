/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public contact address shown on /contact. Unset: no address is shown. */
  readonly VITE_CONTACT_EMAIL?: string;
}
