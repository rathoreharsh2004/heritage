/** Firebase identity and Firestore administrator access for the Admin Panel. */
const Auth = (() => {
  let currentUser = null;

  async function authorize(user) {
    currentUser = null;
    if (!user) return false;
    try {
      await Database.verifyAdmin(user);
    } catch (error) {
      if (error.code === 'permission-denied') {
        throw new Error('This Firebase account does not have administrator access.');
      }
      throw error;
    }
    currentUser = {
      uid: user.uid,
      email: user.email,
      username: user.email ? user.email.split('@')[0] : 'admin',
      role: 'admin',
    };
    return true;
  }

  async function login(email, password) {
    if (!email || !password) throw new Error('Enter your email and password.');
    if (!Database.isConfigured()) throw new Error('Firebase Authentication is unavailable.');
    const auth = firebase.auth();
    const { user } = await auth.signInWithEmailAndPassword(email, password);
    try {
      await authorize(user);
      return currentUser;
    } catch (error) {
      await auth.signOut();
      throw error;
    }
  }

  async function logout() {
    await firebase.auth().signOut();
    currentUser = null;
    window.location.hash = '#login';
    window.dispatchEvent(new Event('hashchange'));
  }

  function checkSession() {
    if (!Database.isConfigured()) return Promise.resolve(false);
    const auth = firebase.auth();
    return new Promise((resolve, reject) => {
      const unsubscribe = auth.onAuthStateChanged(user => {
        unsubscribe();
        authorize(user).then(resolve, reject);
      }, reject);
    });
  }

  return {
    getUser: () => currentUser,
    isAuthenticated: () => Boolean(currentUser && firebase.auth().currentUser?.uid === currentUser.uid),
    login,
    logout,
    checkSession,
    changePassword: password => firebase.auth().currentUser.updatePassword(password),
    sendPasswordReset: email => firebase.auth().sendPasswordResetEmail(email),
  };
})();
