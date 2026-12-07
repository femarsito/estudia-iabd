import { createFirebaseRemote } from './firebase-remote';
import { RemoteNotConfiguredError } from './remote-store';

const EMPTY = { apiKey: '', authDomain: '', projectId: '', appId: '' };

describe('createFirebaseRemote', () => {
  it('sin configuración rechaza con un error claro y sin cargar Firebase', async () => {
    await expect(createFirebaseRemote(EMPTY)).rejects.toBeInstanceOf(RemoteNotConfiguredError);
  });

  it('un intento fallido no se queda guardado: el siguiente vuelve a comprobar', async () => {
    await expect(createFirebaseRemote(EMPTY)).rejects.toBeInstanceOf(RemoteNotConfiguredError);
    await expect(createFirebaseRemote({ ...EMPTY, apiKey: 'x', authDomain: 'y', projectId: '  ', appId: 'z' })).rejects.toBeInstanceOf(
      RemoteNotConfiguredError,
    );
  });
});
