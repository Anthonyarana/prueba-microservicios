// Tipos de Vite (import.meta.env, importar CSS, etc.).
/// <reference types="vite/client" />

// Variables de entorno del frontend (frontend/.env.local, no se sube a Git).
interface ImportMetaEnv {
  /** URL base de la API, por ejemplo http://localhost:3001/api (host) o http://192.168.56.10/api (VMs). */
  readonly VITE_API_URL?: string
}

// import.meta.env usa los tipos de arriba: TypeScript avisa si se escribe mal el nombre.
interface ImportMeta {
  readonly env: ImportMetaEnv
}
