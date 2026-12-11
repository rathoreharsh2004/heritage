const Auth = (() => {
  const adminUid = 'N5qIoWgku6cbbzDMUcVUCj1jAUA2';
  const approvedEmails = ['admin@rathoreheritage.com', 'rathoreheritagedevelopers@gmail.com'];
  let profile = null;

  function service() {
    return Database.isConfigured() ? firebase.auth() : null;
  }

  async function authorize(user) {
    const { claims } = await user.getIdTokenResult();
    if (user.uid !== adminUid && claims.admin !== true && claims.role !== 'admin' &&
        !(claims.email_verified === true && approvedEmails.includes(claims.email))) {
      await service().signOut();
      throw new Error('This Firebase account does not have administrator access.');
    }
    profile = { uid: user.uid, email: user.email, username: user.email?.split('@')[0] || 'admin', role: 'admin' };
    return profile;
  }

  async function login(email, password) {
    const auth = service();
    if (!auth) throw new Error('Firebase Authentication is unavailable.');
    try {
      const { user } = await auth.signInWithEmailAndPassword(email.trim(), password);
      return await authorize(user);
    } catch (error) {
      if (['auth/user-not-found', 'auth/wrong-password', 'auth/invalid-credential', 'auth/invalid-login-credentials'].includes(error.code)) {
        throw new Error('Invalid email or password.');
      }
      throw error;
    }
  }

  async function checkSession() {
    const auth = service();
    if (!auth) return false;
    return new Promise(resolve => {
      const unsubscribe = auth.onAuthStateChanged(async user => {
        unsubscribe();
        try {
          resolve(!!user && !!(await authorize(user)));
        } catch {
          profile = null;
          resolve(false);
        }
      }, () => resolve(false));
    });
  }

  async function logout() {
    await service()?.signOut();
    profile = null;
    window.location.hash = '#login';
    window.dispatchEvent(new Event('hashchange'));
  }

  async function reauthenticate(currentPassword) {
    if (!isAuthenticated()) throw new Error('Sign in to manage your account.');
    const user = service().currentUser;
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, currentPassword));
    return user;
  }

  async function requestEmailChange(currentPassword, newEmail) {
    const user = await reauthenticate(currentPassword);
    const { claims } = await user.getIdTokenResult(true);
    if (user.uid !== adminUid && claims.admin !== true && claims.role !== 'admin') {
      throw new Error('Contact the principal administrator before changing this email.');
    }
    if (typeof user.verifyBeforeUpdateEmail !== 'function') throw new Error('Verified email change is unavailable.');
    await user.verifyBeforeUpdateEmail(newEmail.trim());
    return true;
  }

  async function changePassword(password, currentPassword) {
    if (!isAuthenticated()) throw new Error('Sign in to change your password.');
    const user = await reauthenticate(currentPassword);
    await user.updatePassword(password);
    return true;
  }

  async function sendPasswordReset(email) {
    const auth = service();
    if (!auth) throw new Error('Firebase Authentication is unavailable.');
    await auth.sendPasswordResetEmail(email.trim());
    return true;
  }

  function isAuthenticated() {
    return !!profile && service()?.currentUser?.uid === profile.uid;
  }

  return { getUser: () => isAuthenticated() ? profile : null, isAuthenticated, login, logout, checkSession, changePassword, requestEmailChange, sendPasswordReset };
})();
