interface ImportMetaEnv {
  /** `"true"` answers the API from the in-browser mocks (development only). See .env.example. */
  readonly VITE_USE_MOCKS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
