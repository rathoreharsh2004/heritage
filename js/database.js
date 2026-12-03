/** Shared Firestore service for the public website and Admin Panel. */
const Database = (() => {
  let db;
  let auth;

  function init() {
    if (db) return true;
    const config = window.FIREBASE_CONFIG;
    if (typeof firebase === 'undefined' || !config?.projectId || !config.apiKey) return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(config);
      auth = firebase.auth();
      db = firebase.firestore();
      return true;
    } catch (error) {
      console.error('[Firebase initialization]', error);
      return false;
    }
  }

  init();

  function collection(name) {
    if (!db) throw new Error('Firebase is unavailable.');
    return db.collection(name);
  }

  function requireAdminSession() {
    if (!auth?.currentUser) throw new Error('Sign in to save changes.');
  }

  const publishedCollections = new Set([
    'leaders', 'craftsmanship', 'materials', 'projects', 'rawMaterials', 'darbarSlides', 'services', 'reviews',
  ]);

  function markPublished(transaction, name) {
    if (publishedCollections.has(name)) {
      transaction.set(collection('cmsPublication').doc(name), { managed: true });
    }
  }

  const timestamp = () => firebase.firestore.FieldValue.serverTimestamp();
  const server = { source: 'server' };
  const row = doc => ({ ...doc.data(), id: doc.id });
  const ordered = snap => snap.docs.map(row).sort((a, b) => (a.order || 0) - (b.order || 0));
  const sections = snap => Object.fromEntries(snap.docs.map(doc => [doc.id, doc.data()]));
  const dateString = value => value?.toDate ? value.toDate().toISOString() : value;

  // Transactions require a server response and do not enqueue offline writes.
  function commit(write, audit) {
    if (!db) throw new Error('Firebase is unavailable.');
    if (navigator.onLine === false) throw new Error('You are offline. Reconnect and try again.');
    const log = audit && collection('auditLogs').doc();
    return db.runTransaction(async transaction => {
      await write(transaction);
      if (log) {
        transaction.set(log, {
          action: audit[0], entity: audit[1], details: audit[2],
          adminEmail: auth.currentUser?.email || '',
          timestamp: timestamp(),
        });
      }
    });
  }

  async function initializeCollection(name, records) {
    requireAdminSession();
    if (!publishedCollections.has(name) || !records.length) throw new Error('No baseline is available for this collection.');
    if (!(await collection(name).limit(1).get(server)).empty) {
      throw new Error('This collection already contains records.');
    }
    const marker = collection('cmsPublication').doc(name);
    const refs = records.map(record => collection(name).doc(record.slug || record.id));
    await commit(async tx => {
      const snapshots = await Promise.all([tx.get(marker), ...refs.map(ref => tx.get(ref))]);
      if (snapshots.some(snap => snap.exists)) throw new Error('This collection has already been initialized.');
      records.forEach((record, index) => tx.set(refs[index], record));
      markPublished(tx, name);
    }, ['Initialize', name, `Imported ${records.length} baseline records`]);
  }

  async function getDoc(name, id) {
    const snap = await collection(name).doc(id).get(server);
    return snap.exists ? row(snap) : null;
  }

  async function saveSingleton(name, id, data) {
    requireAdminSession();
    const ref = collection(name).doc(id);
    await commit(tx => tx.set(ref, { ...data, updatedAt: timestamp() }, { merge: true }),
      ['Update', name, id]);
  }

  async function publishSection(id, data) {
    requireAdminSession();
    await commit(tx => {
      tx.set(collection('sections').doc(id), { ...data, updatedAt: timestamp() }, { merge: true });
      tx.delete(collection('sectionDrafts').doc(id));
    }, ['Publish', 'sections', id]);
  }

  async function createDoc(name, data) {
    requireAdminSession();
    const ref = collection(name).doc();
    await commit(tx => {
      tx.set(ref, { ...data, id: ref.id, createdAt: timestamp(), updatedAt: timestamp() });
      markPublished(tx, name);
    },
      ['Create', name, data.title || data.name || ref.id]);
    return { ...data, id: ref.id };
  }

  async function updateDoc(name, id, data) {
    requireAdminSession();
    const ref = collection(name).doc(id);
    await commit(tx => {
      tx.update(ref, { ...data, updatedAt: timestamp() });
      markPublished(tx, name);
    },
      ['Update', name, id]);
  }

  async function deleteDoc(name, id) {
    requireAdminSession();
    const ref = collection(name).doc(id);
    await commit(tx => {
      tx.delete(ref);
      markPublished(tx, name);
    }, ['Delete', name, id]);
  }

  async function datedRows(name, field, filterField, filterValue) {
    let query = collection(name);
    if (filterValue && filterValue !== 'all') query = query.where(filterField, '==', filterValue);
    if (name === 'auditLogs') query = query.orderBy(field, 'desc').limit(50);
    const snap = await query.get(server);
    return snap.docs.map(doc => {
      const data = row(doc);
      return { ...data, [field]: dateString(data[field]) };
    }).sort((a, b) => Date.parse(b[field] || 0) - Date.parse(a[field] || 0));
  }

  async function createEnquiry(payload) {
    const ref = collection('enquiries').doc();
    await commit(tx => tx.set(ref, { ...payload, status: 'new', createdAt: timestamp() }));
    return { id: ref.id };
  }

  async function submitReview(payload) {
    const ref = collection('reviewSubmissions').doc();
    await commit(tx => tx.set(ref, { ...payload, createdAt: timestamp() }));
  }

  async function publishReview(id) {
    requireAdminSession();
    const submission = collection('reviewSubmissions').doc(id);
    await commit(async tx => {
      const snap = await tx.get(submission);
      if (!snap.exists) throw new Error('This review has already been handled.');
      const { createdAt, ...review } = snap.data();
      tx.set(collection('reviews').doc(id), {
        ...review, order: 0, isActive: true, createdAt: timestamp(),
      });
      tx.delete(submission);
      markPublished(tx, 'reviews');
    }, ['Publish', 'reviews', id]);
  }

  async function getMedia(search = '', category = 'all') {
    const media = await datedRows('media', 'createdAt', 'category', category);
    const term = search.toLowerCase();
    return media.filter(item => !term || [item.filename, item.altText].some(
      value => typeof value === 'string' && value.toLowerCase().includes(term)));
  }

  async function uploadMedia(file, category = 'general', altText = '') {
    requireAdminSession();
    // Check cloud access before creating an asset.
    await verifyAdmin(auth.currentUser);
    const asset = await ImageKitService.uploadFile(file, auth.currentUser);
    try {
      return await createDoc('media', {
        filename: asset.name || file.name,
        originalName: file.name,
        url: asset.url,
        thumbnailUrl: asset.thumbnailUrl || asset.url,
        fileId: asset.fileId,
        size: asset.size || file.size,
        mimeType: file.type,
        altText: altText || file.name.replace(/\.[^.]+$/, ''),
        category,
        provider: 'imagekit',
      });
    } catch (error) {
      throw new Error(`ImageKit received the file, but Firestore could not register it. Asset ID: ${asset.fileId}. ${error.message}`);
    }
  }

  async function verifyAdmin(user) {
    if (!user || auth?.currentUser?.uid !== user.uid) throw new Error('Sign in as a Firebase administrator.');
    await collection('cmsAccess').limit(1).get(server);
  }

  function subscribe(ref, transform, callback, onError) {
    return ref.onSnapshot({ includeMetadataChanges: true }, snap => {
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) callback(transform(snap));
    }, onError);
  }

  async function getDashboardStats() {
    const [projects, craftsmanship, materials, enquiries, media, logs] = await Promise.all([
      getCollection('projects'), getCollection('craftsmanship'), getCollection('materials'),
      getEnquiries(), getMedia(), getAuditLogs(),
    ]);
    return {
      stats: {
        projects: projects.length, craftsmanship: craftsmanship.length, materials: materials.length,
        enquiries: enquiries.length, newEnquiries: enquiries.filter(item => item.status === 'new').length,
        mediaFiles: media.length,
      },
      recentEnquiries: enquiries.slice(0, 5),
      recentLogs: logs.slice(0, 8),
      recentMedia: media.slice(0, 6),
    };
  }

  const getCollection = async name => ordered(await collection(name).get(server));
  const getEnquiries = status => datedRows('enquiries', 'createdAt', 'status', status);
  const getAuditLogs = () => datedRows('auditLogs', 'timestamp');
  return {
    isConfigured: () => Boolean(db),
    verifyAdmin,
    getSettings: () => getDoc('settings', 'general'),
    saveSettings: data => saveSingleton('settings', 'general', data),
    getSections: async () => sections(await collection('sections').get(server)),
    getSectionDrafts: async () => sections(await collection('sectionDrafts').get(server)),
    saveSectionDraft: (id, data) => saveSingleton('sectionDrafts', id, data),
    saveSection: publishSection,
    getCollection, getDoc, createDoc, updateDoc, deleteDoc, initializeCollection,
    getEnquiries, createEnquiry,
    updateEnquiryStatus: (id, status) => updateDoc('enquiries', id, { status }),
    deleteEnquiry: id => deleteDoc('enquiries', id),
    getMedia, uploadMedia,
    submitReview, publishReview,
    getReviewSubmissions: () => datedRows('reviewSubmissions', 'createdAt'),
    deleteReviewSubmission: id => deleteDoc('reviewSubmissions', id),
    getAuditLogs, getDashboardStats,
    onSettingsChange: (callback, error) => subscribe(collection('settings').doc('general'),
      snap => snap.exists ? snap.data() : null, callback, error),
    onSectionsChange: (callback, error) => subscribe(collection('sections'), sections, callback, error),
    onCollectionChange: (name, callback, error) => subscribe(collection(name), ordered, callback, error),
  };
})();
