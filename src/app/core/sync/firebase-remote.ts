import { AnswerRecord } from '../models';
import { FirebaseConfig, firebaseConfig, isConfigured } from './firebase-config';
import { RemoteNotConfiguredError, RemoteOfflineError, RemoteStore } from './remote-store';
import { RemoteSnapshot, RemoteState } from './sync-codec';

/** Sin conexión Firestore deja las escrituras en cola y no responde hasta volver: pasado esto se da por «sin red». */
const REQUEST_TIMEOUT_MS = 15_000;

let loading: Promise<RemoteStore> | null = null;

/** Carga Firebase (en un trozo aparte, solo al usarlo) y devuelve el remoto. Se crea una sola vez. */
export function createFirebaseRemote(config: FirebaseConfig = firebaseConfig): Promise<RemoteStore> {
  loading ??= build(config).catch((e) => {
    loading = null;
    throw e;
  });
  return loading;
}

async function build(config: FirebaseConfig): Promise<RemoteStore> {
  if (!isConfigured(config)) throw new RemoteNotConfiguredError();
  const [{ initializeApp }, auth, fs] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
  const app = initializeApp(config);
  const authentication = auth.getAuth(app);
  await authentication.authStateReady(); // espera a que se recupere la sesión anterior, si la había
  // Caché persistente y compartida entre pestañas: las escrituras sin conexión esperan en el dispositivo.
  const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });

  const uid = () => {
    const user = authentication.currentUser;
    if (!user) throw new Error('No hay sesión iniciada');
    return user.uid;
  };

  async function call<T>(operation: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new RemoteOfflineError();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new RemoteOfflineError()), REQUEST_TIMEOUT_MS);
    });
    try {
      return await Promise.race([operation(), timeout]);
    } catch (e) {
      if ((e as { code?: string }).code === 'unavailable') throw new RemoteOfflineError();
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    uid: () => authentication.currentUser?.uid ?? null,
    email: () => authentication.currentUser?.email ?? null,

    async signIn() {
      const credential = await auth.signInWithPopup(authentication, new auth.GoogleAuthProvider());
      return credential.user.uid;
    },

    signOut: () => auth.signOut(authentication),

    readAll: () =>
      call(async (): Promise<RemoteSnapshot> => {
        const id = uid();
        const [answers, state] = await Promise.all([
          fs.getDocs(fs.collection(db, 'users', id, 'answers')),
          fs.getDoc(fs.doc(db, 'users', id, 'meta', 'state')),
        ]);
        const answersByDay: RemoteSnapshot['answersByDay'] = {};
        answers.forEach((d) => {
          answersByDay[d.id] = (d.data()['answers'] ?? {}) as Record<string, AnswerRecord>;
        });
        return { answersByDay, state: state.exists() ? (state.data() as RemoteState) : null };
      }),

    // merge: el mapa de respuestas del día se fusiona con el que ya hubiera, así dos dispositivos no se pisan.
    writeDays: (days) =>
      call(async () => {
        const id = uid();
        await Promise.all(Object.entries(days).map(([day, answers]) => fs.setDoc(fs.doc(db, 'users', id, 'answers', day), { answers }, { merge: true })));
      }),

    writeState: (state) => call(() => fs.setDoc(fs.doc(db, 'users', uid(), 'meta', 'state'), state)),
  };
}
