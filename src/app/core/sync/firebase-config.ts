/**
 * Configuración web del proyecto de Firebase. No es secreta: va en el navegador de todo el que abre la app.
 * Lo que protege los datos son las reglas de Firestore (`firestore.rules`), no esta configuración.
 * Se rellena con los datos del paso 6 de docs/sincronizacion-firebase.md; mientras esté vacía, la sincronización
 * aparece como «todavía no configurada» y la app funciona igual que siempre.
 */
export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export const firebaseConfig: FirebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  appId: '',
};

export const isConfigured = (config: FirebaseConfig): boolean => Object.values(config).every((v) => v.trim() !== '');
