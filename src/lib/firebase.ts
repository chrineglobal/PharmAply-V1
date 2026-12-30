import { createClient } from "@supabase/supabase-js";

let supabaseUrl = (import.meta as any).env.VITE_SUPABASE_URL || (import.meta as any).env.SUPABASE_URL || 'https://placeholder.supabase.co';
if (supabaseUrl && !supabaseUrl.startsWith('http://') && !supabaseUrl.startsWith('https://')) {
  supabaseUrl = 'https://' + supabaseUrl;
}
const supabaseKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY || (import.meta as any).env.SUPABASE_ANON_KEY || (import.meta as any).env.SUPABASE_KEY || 'placeholder';

const customFetch = async (url: RequestInfo | URL, options?: RequestInit): Promise<Response> => {
  if (supabaseUrl === 'https://placeholder.supabase.co') {
    console.warn(`[Supabase Mock] Intercepted fetch to ${url}`);
    
    // Provide a basic mock response for session/auth checks so the app doesn't crash completely.
    if (typeof url === 'string' && url.includes('/auth/v1/user')) {
       return new Response(JSON.stringify({ user: null }), { status: 200, headers: {'Content-Type': 'application/json'} });
    }
    
    // For other requests, fail gracefully.
    return new Response(JSON.stringify({ error: "Supabase not configured locally." }), { status: 400, headers: {'Content-Type': 'application/json'} });
  }
  
  // Do not catch the fetch error so it bubbles up to Supabase correctly.
  return await fetch(url, options);
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: {
    fetch: customFetch
  }
});
export const initializeApp = () => supabase;

export type User = any;

// --- AUTH --- //
export const auth: any = {
  currentUser: null,
};

export const getAuth = () => auth;

const PUBLIC_CACHE_TABLES = new Set([
  'products',
  'produits_patients',
  'ux_categories',
  'categories',
  'flash_sales',
  'pharmacies',
  'settings',
  'reviews',
]);

let activeCacheUid: string | null = null;

export const setActiveCacheUid = (uid: string | null) => {
  activeCacheUid = uid;
};

export const clearUserLocalCaches = (specificUid?: string | null) => {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k === 'local_calendar_events') {
        keysToRemove.push(k);
        continue;
      }
      if (specificUid) {
        if (k.startsWith(`db_cache_u_${specificUid}_`) || k === `local_calendar_events_${specificUid}`) {
          keysToRemove.push(k);
        }
      } else {
        // Clear all legacy unscoped caches and all user-scoped private caches
        if (k.startsWith('db_cache_')) {
          const isPublic = Array.from(PUBLIC_CACHE_TABLES).some((t) => k === `db_cache_pub_${t}`);
          if (!isPublic) keysToRemove.push(k);
        }
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (e) {}
};

export const onAuthStateChanged = (authObj: any, cb: (user: any) => void) => {
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
    if (session?.user) {
      if (activeCacheUid && activeCacheUid !== session.user.id) {
        clearUserLocalCaches(activeCacheUid);
        try { localStorage.removeItem('impersonation_state'); } catch (e) {}
        try { window.dispatchEvent(new CustomEvent('pharmaply_auth_cleared')); } catch (e) {}
      }
      activeCacheUid = session.user.id;
      auth.currentUser = {
        uid: session.user.id,
        email: session.user.email,
        emailVerified: session.user.email_confirmed_at != null,
        displayName: session.user.user_metadata?.displayName,
        photoURL: session.user.user_metadata?.photoURL,
      };
      cb(auth.currentUser);
    } else {
      if (activeCacheUid) {
        clearUserLocalCaches(activeCacheUid);
      }
      try { localStorage.removeItem('impersonation_state'); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent('pharmaply_auth_cleared')); } catch (e) {}
      activeCacheUid = null;
      auth.currentUser = null;
      cb(null);
    }
  });
  // Trigger immediately
  supabase.auth.getSession().then(({data, error}) => {
    if (error) {
       if (error.message.includes("Refresh Token Not Found") || error.message.includes("Invalid Refresh Token")) {
          supabase.auth.signOut();
       } else {
          console.warn("Auth session error:", error.message);
       }
    }
    if (data?.session?.user && !error) {
       if (activeCacheUid && activeCacheUid !== data.session.user.id) {
         clearUserLocalCaches(activeCacheUid);
       }
       activeCacheUid = data.session.user.id;
       auth.currentUser = {
        uid: data.session.user.id,
        email: data.session.user.email,
        emailVerified: data.session.user.email_confirmed_at != null,
        displayName: data.session.user.user_metadata?.displayName,
        photoURL: data.session.user.user_metadata?.photoURL,
      };
      cb(auth.currentUser);
    } else {
      activeCacheUid = null;
      auth.currentUser = null;
      cb(null);
    }
  }).catch((err) => {
    console.warn("Failed to get auth session (possibly missing config or network issue):", err);
    activeCacheUid = null;
    auth.currentUser = null;
    cb(null);
  });

  return () => { subscription.unsubscribe() };
};

export const signInWithEmailAndPassword = async (authObj: any, email: string, pass: string) => {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: pass });
  if (error) {
    const err: any = new Error(error.message);
    if (error.message.includes('Invalid login credentials')) err.code = 'auth/invalid-credential';
    if (error.message.includes('Email not confirmed')) err.code = 'auth/unverified-email';
    throw err;
  }
  if (activeCacheUid && activeCacheUid !== data.user.id) {
    clearUserLocalCaches(activeCacheUid);
  }
  // Remove any legacy unscoped caches, impersonation state, and in-memory profile caches on login
  clearUserLocalCaches();
  try { localStorage.removeItem('impersonation_state'); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('pharmaply_auth_cleared')); } catch (e) {}
  activeCacheUid = data.user.id;
  auth.currentUser = {
    uid: data.user.id,
    email: data.user.email,
    emailVerified: data.user.email_confirmed_at != null,
    displayName: data.user.user_metadata?.displayName,
    photoURL: data.user.user_metadata?.photoURL,
  };
  return { user: { uid: data.user.id, email: data.user.email } };
};

export const createUserWithEmailAndPassword = async (authObj: any, email: string, pass: string) => {
  const normalizedEmail = (email || '').trim().toLowerCase();

  // Safety: never call signUp while another account's session is still active
  try {
    const { data: existingSessionData } = await supabase.auth.getSession();
    if (existingSessionData?.session?.user) {
      await supabase.auth.signOut();
    }
  } catch (e) {}
  clearUserLocalCaches();
  try {
    localStorage.removeItem('impersonation_state');
  } catch (e) {}
  activeCacheUid = null;
  auth.currentUser = null;

  const { data, error } = await supabase.auth.signUp({ email: normalizedEmail, password: pass });
  if (error) {
    const err: any = new Error(error.message);
    const lowerMsg = (error.message || '').toLowerCase();
    if (lowerMsg.includes('already registered') || lowerMsg.includes('already exists') || lowerMsg.includes('user already')) {
      err.code = 'auth/email-already-in-use';
    }
    throw err;
  }
  // Supabase anti-enumeration returns empty identities[] when email already exists
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    const dupErr: any = new Error('This email address is already registered.');
    dupErr.code = 'auth/email-already-in-use';
    throw dupErr;
  }
  if (!data?.user?.id) {
    const err: any = new Error('Could not create account.');
    err.code = 'auth/operation-not-allowed';
    throw err;
  }

  // Only treat the user as signed in if Supabase actually issued a session.
  // When email confirmation is required, data.session is null.
  const hasSession = Boolean(data.session?.user && data.session.user.id === data.user.id);
  if (hasSession) {
    activeCacheUid = data.user.id;
    auth.currentUser = {
      uid: data.user.id,
      email: data.user.email,
      emailVerified: data.user.email_confirmed_at != null,
      displayName: data.user.user_metadata?.displayName,
      photoURL: data.user.user_metadata?.photoURL,
    };
  } else {
    activeCacheUid = null;
    auth.currentUser = null;
  }

  return {
    user: { uid: data.user.id, email: data.user.email },
    session: data.session || null,
    requiresEmailConfirmation: !hasSession,
  };
};

export const signOut = async (authObj: any) => {
  clearUserLocalCaches();
  try {
    localStorage.removeItem('impersonation_state');
  } catch (e) {}
  try {
    window.dispatchEvent(new CustomEvent('pharmaply_auth_cleared'));
  } catch (e) {}
  activeCacheUid = null;
  auth.currentUser = null;
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
};

export const updateProfile = async (userObj: any, profile: { displayName?: string, photoURL?: string }) => {
  if (userObj) {
    if (profile.displayName !== undefined) userObj.displayName = profile.displayName;
    if (profile.photoURL !== undefined) userObj.photoURL = profile.photoURL;
  }
  if (auth.currentUser) {
    if (profile.displayName !== undefined) auth.currentUser.displayName = profile.displayName;
    if (profile.photoURL !== undefined) auth.currentUser.photoURL = profile.photoURL;
  }
  try {
    const { error } = await supabase.auth.updateUser({
      data: {
        displayName: profile.displayName,
        photoURL: profile.photoURL,
        name: profile.displayName,
        photoUrl: profile.photoURL,
        avatar_url: profile.photoURL
      }
    });
    if (error) console.warn("Supabase auth updateUser warning:", error.message);
  } catch (e) {
    console.warn("Supabase auth updateUser error:", e);
  }

  // Also sync to users table document and cascade to all orders and prescriptions
  const uid = userObj?.uid || auth.currentUser?.uid;
  if (uid) {
    try {
      const userDocRef = doc(db, 'users', uid);
      const updateData: any = {
        updatedAt: new Date().toISOString()
      };
      if (profile.displayName !== undefined) {
        updateData.displayName = profile.displayName;
        updateData.name = profile.displayName;
        updateData.fullName = profile.displayName;
      }
      if (profile.photoURL !== undefined) {
        updateData.photoURL = profile.photoURL;
        updateData.photoUrl = profile.photoURL;
        updateData.avatar_url = profile.photoURL;
        updateData.avatar = profile.photoURL;
      }
      await setDoc(userDocRef, updateData, { merge: true });

      // Cascade to orders and prescriptions
      const cascadePayload: any = {};
      if (profile.displayName !== undefined) {
        cascadePayload.patientName = profile.displayName;
      }
      if (profile.photoURL !== undefined) {
        cascadePayload.patientPhoto = profile.photoURL;
        cascadePayload.patientPhotoUrl = profile.photoURL;
      }

      if (Object.keys(cascadePayload).length > 0) {
        try {
          const ordQuery = query(collection(db, 'orders'), where('patientId', '==', uid));
          const ordSnap = await getDocs(ordQuery);
          ordSnap.docs.forEach(d => {
            updateDoc(doc(db, 'orders', d.id), cascadePayload).catch(() => {});
          });

          const prescQuery = query(collection(db, 'prescriptions'), where('patientId', '==', uid));
          const prescSnap = await getDocs(prescQuery);
          prescSnap.docs.forEach(d => {
            updateDoc(doc(db, 'prescriptions', d.id), cascadePayload).catch(() => {});
          });
        } catch (cascadeErr) {
          console.warn("Cascade update to orders/prescriptions warning:", cascadeErr);
        }
      }
    } catch (e) {
      console.warn("Could not sync profile to users collection:", e);
    }
  }

  window.dispatchEvent(new CustomEvent('user_profile_updated', { detail: { profile } }));
};

export const updatePassword = async (authObj: any, password: string) => {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(error.message);
};

export const sendPasswordResetEmail = async (authObj: any, email: string) => {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + '/forget-password'
  });
  if (error) throw new Error(error.message);
};

export const signInWithPopup = async (authObj: any, provider: any) => {
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: provider.providerName });
  if (error) throw new Error(error.message);
  return data;
};

export const GoogleAuthProvider = class { providerName = 'google'; };
export const googleProvider = new GoogleAuthProvider();
export const setPersistence = async () => {};
export const browserLocalPersistence = {};


// --- FIRESTORE --- //
export const db = supabase;
export const getFirestore = () => db;

class MockTimestamp {
  seconds: number;
  nanoseconds: number;
  constructor(date: Date) {
    this.seconds = Math.floor(date.getTime() / 1000);
    this.nanoseconds = (date.getTime() % 1000) * 1000000;
  }
  toMillis() { return this.seconds * 1000 + this.nanoseconds / 1000000; }
  toDate() { return new Date(this.toMillis()); }
}

export const serverTimestamp = () => new Date().toISOString(); 

export const collection = (dbObj: any, path: string) => {
  return { type: 'collection', path, table: path.split('/')[0] };
};

const genId = () => Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

export const doc = (dbObj: any, pathOrCollection: any, ...segments: string[]) => {
  let table = '';
  let id = '';
  if (typeof pathOrCollection === 'string') {
    const parts = [pathOrCollection, ...segments].join('/').split('/');
    table = parts[0];
    id = parts[1] || genId();
  } else {
    table = pathOrCollection.table;
    id = segments[0] || genId();
  }
  return { type: 'doc', table, id, path: `${table}/${id}` };
};

const toDatabaseRecord = (table: string, id: string, docData: any) => {
  if (table === 'products') {
     const commName = docData.nom_commercial || docData.commercial_name || docData.name || '';
     const img = docData.image_url || docData.imageUrl || docData.image || docData.ImageURL || null;
     const brand = docData.brand || docData.marque || '';
     const category = docData.category || docData.categorie || docData.categorie_ux || docData.ux_category || 'Général';
     const catId = docData.category_id || docData.ux_category_id || null;
     return {
        id: id,
        nom_commercial: commName,
        commercial_name: commName,
        name: commName,
        dci: docData.description || docData.dci || '',
        description: docData.description || docData.dci || '',
        dosage: docData.dosage || '',
        form: docData.form || docData.forme || '',
        forme: docData.forme || docData.form || '',
        brand: brand,
        marque: brand,
        category: category,
        categorie: category,
        categorie_ux: category,
        ux_category: category,
        category_id: catId,
        ux_category_id: catId,
        is_prescription_required: docData.requiresPrescription !== undefined ? !!docData.requiresPrescription : (!!docData.is_prescription_required || false),
        price: docData.price ? Number(docData.price) : 0,
        stock: docData.stock ? Number(docData.stock) : 0,
        image_url: img,
        pharmacy_id: docData.pharmacyId || docData.pharmacy_id || null,
        symptoms: docData.symptoms || [],
        effects: docData.effects || docData.effets || '',
        directions: docData.directions || docData.mode_emploi || '',
        created_at: docData.createdAt || docData.created_at || new Date().toISOString()
     };
  }
  if (table === 'produits_patients') {
     const commName = docData.name || docData.commercial_name || docData.nom_commercial || '';
     const img = docData.image_url || docData.imageUrl || docData.image || docData.ImageURL || null;
     const brand = docData.brand || docData.marque || '';
     const category = docData.category || docData.categorie || docData.categorie_ux || docData.ux_category || 'Général';
     const catId = docData.category_id || docData.ux_category_id || null;
     const record: any = {
        id: id,
        nom_commercial: commName,
        commercial_name: commName,
        name: commName,
        dci: docData.description || docData.dci || '',
        description: docData.description || docData.dci || '',
        dosage: docData.dosage || '',
        forme: docData.forme || docData.form || '',
        form: docData.forme || docData.form || '',
        ordonnance_requise: docData.requiresPrescription !== undefined ? !!docData.requiresPrescription : (!!docData.is_prescription_required || false),
        is_prescription_required: docData.requiresPrescription !== undefined ? !!docData.requiresPrescription : (!!docData.is_prescription_required || false),
        categorie_ux: category,
        ux_category: category,
        category: category,
        category_id: catId,
        ux_category_id: catId,
        brand: brand,
        marque: brand,
        price: docData.price ? Number(docData.price) : 0,
        stock: docData.stock ? Number(docData.stock) : 0,
        effects: docData.effects || docData.effets || '',
        directions: docData.directions || docData.mode_emploi || '',
        created_at: docData.createdAt || docData.created_at || new Date().toISOString()
     };
     if (img) record.image_url = img;
     return record;
  }
  if (table === 'ux_categories' || table === 'categories') {
     return {
        id: id,
        name: docData.name || '',
        slug: docData.slug || docData.name?.toLowerCase().replace(/\s+/g, '-') || '',
        icon: docData.icon || '',
        image_url: docData.imageUrl || docData.image_url || null,
        description: docData.description || '',
        created_at: docData.createdAt || docData.created_at || new Date().toISOString()
     };
  }
  if (table === 'drivers') {
    const isOnline = docData.isOnline !== undefined ? !!docData.isOnline : (docData.is_online !== undefined ? !!docData.is_online : false);
    return {
       id,
       data: {
         ...docData,
         id,
         isOnline,
         is_online: isOnline,
       }
    };
  }
  if (table === 'orders') {
    const status = docData.status || 'pending';
    const deliveryMethod = docData.deliveryMethod || docData.delivery_method || docData.delivery_mode || 'delivery';
    const driverId = docData.driverId !== undefined ? docData.driverId : (docData.driver_id !== undefined ? docData.driver_id : null);
    const patientId = docData.patientId !== undefined ? docData.patientId : (docData.patient_id !== undefined ? docData.patient_id : null);
    const pharmacyId = docData.pharmacyId !== undefined ? docData.pharmacyId : (docData.pharmacy_id !== undefined ? docData.pharmacy_id : null);
    const total = docData.total ? Number(docData.total) : 0;

    const fullData = {
       ...docData,
       id,
       status,
       deliveryMethod,
       delivery_method: deliveryMethod,
       delivery_mode: deliveryMethod,
       driverId,
       driver_id: driverId,
       patientId,
       patient_id: patientId,
       pharmacyId,
       pharmacy_id: pharmacyId,
       total
    };
    return {
       id,
       status,
       delivery_method: deliveryMethod,
       delivery_mode: deliveryMethod,
       driver_id: driverId,
       patient_id: patientId,
       pharmacy_id: pharmacyId,
       total,
       data: fullData
    };
  }
  return { id, data: docData };
};

const parseRecordData = (table: string, row: any) => {
  if (!row) return undefined;
  let parsed: any;
  if (table === 'drivers') {
     const dataObj = row.data || {};
     const isOnlineVal = dataObj.isOnline !== undefined ? !!dataObj.isOnline : (
        dataObj.is_online !== undefined ? !!dataObj.is_online : (
           row.isOnline !== undefined ? !!row.isOnline : (
              row.is_online !== undefined ? !!row.is_online : false
           )
        )
     );
     parsed = {
        ...row,
        ...dataObj,
        id: row.id || dataObj.id,
        isOnline: isOnlineVal,
        is_online: isOnlineVal,
     };
     delete parsed.data;
  } else if (table === 'orders') {
     const dataObj = row.data || {};
     const status = (dataObj.status && dataObj.status !== 'pending' ? dataObj.status : null) 
       || (row.status && row.status !== 'pending' ? row.status : null) 
       || dataObj.status 
       || row.status 
       || 'pending';
     const deliveryMethod = dataObj.deliveryMethod || dataObj.delivery_method || row.delivery_method || row.delivery_mode || row.deliveryMethod || 'delivery';
     const driverId = dataObj.driverId !== undefined ? dataObj.driverId : (row.driver_id !== undefined ? row.driver_id : null);
     const patientId = dataObj.patientId !== undefined ? dataObj.patientId : (row.patient_id !== undefined ? row.patient_id : null);
     const pharmacyId = dataObj.pharmacyId !== undefined ? dataObj.pharmacyId : (row.pharmacy_id !== undefined ? row.pharmacy_id : null);
     const total = Number(dataObj.total ?? (row.total && row.total > 0 ? row.total : 0));

     parsed = {
        ...row,
        ...dataObj,
        id: row.id || dataObj.id,
        status,
        deliveryMethod,
        delivery_method: deliveryMethod,
        driverId,
        driver_id: driverId,
        patientId,
        patient_id: patientId,
        pharmacyId,
        pharmacy_id: pharmacyId,
        total
     };
     delete parsed.data;
  } else if (row.data) {
     parsed = { ...row.data };
  } else if (table === 'products') {
     const img = row.image_url || row.image || row.imageUrl || row.ImageURL || "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&q=80";
     const catVal = row.category || row.categorie || row.categorie_ux || row.ux_category || '';
     parsed = {
        name: row.commercial_name || row.nom_commercial || row.name || '',
        commercial_name: row.commercial_name || row.nom_commercial || row.name || '',
        nom_commercial: row.nom_commercial || row.commercial_name || row.name || '',
        description: row.dci || row.description || '',
        dci: row.dci || row.description || '',
        dosage: row.dosage || '',
        form: row.form || row.forme || '',
        forme: row.forme || row.form || '',
        brand: row.brand || row.marque || '',
        marque: row.marque || row.brand || '',
        category: catVal,
        categorie: catVal,
        categorie_ux: catVal,
        ux_category: catVal,
        category_id: row.category_id || row.ux_category_id || null,
        ux_category_id: row.ux_category_id || row.category_id || null,
        requiresPrescription: row.is_prescription_required !== undefined ? !!row.is_prescription_required : (!!row.requires_prescription || !!row.ordonnance_requise || false),
        is_prescription_required: row.is_prescription_required !== undefined ? !!row.is_prescription_required : (!!row.requires_prescription || !!row.ordonnance_requise || false),
        price: row.price ? Number(row.price) : 0,
        stock: row.stock !== undefined ? Number(row.stock) : 0,
        imageUrl: img,
        image_url: img,
        effects: row.effects || row.effets || '',
        directions: row.directions || row.mode_emploi || '',
        pharmacyId: row.pharmacy_id || null,
        isGlobal: row.is_global !== undefined ? row.is_global : (row.pharmacy_id === null),
        createdAt: row.created_at || null,
        ...row 
     };
  } else if (table === 'produits_patients') {
     const img = row.image_url || row.image || row.imageUrl || row.ImageURL || "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?w=400&q=80";
     const catVal = row.category || row.categorie || row.categorie_ux || row.ux_category || '';
     parsed = {
        name: row.nom_commercial || row.commercial_name || row.name || '',
        commercial_name: row.nom_commercial || row.commercial_name || row.name || '',
        nom_commercial: row.nom_commercial || row.commercial_name || row.name || '',
        description: row.dci || row.description || '',
        dci: row.dci || row.description || '',
        dosage: row.dosage || '',
        form: row.forme || row.form || '',
        forme: row.forme || row.form || '',
        brand: row.brand || row.marque || '',
        marque: row.marque || row.brand || '',
        category: catVal,
        categorie: catVal,
        categorie_ux: catVal,
        ux_category: catVal,
        category_id: row.category_id || row.ux_category_id || null,
        ux_category_id: row.ux_category_id || row.category_id || null,
        requiresPrescription: row.is_prescription_required !== undefined ? !!row.is_prescription_required : (!!row.requires_prescription || !!row.ordonnance_requise || false),
        is_prescription_required: row.is_prescription_required !== undefined ? !!row.is_prescription_required : (!!row.requires_prescription || !!row.ordonnance_requise || false),
        price: row.price ? Number(row.price) : 0,
        stock: row.stock !== undefined ? Number(row.stock) : 0,
        imageUrl: img,
        image_url: img,
        effects: row.effects || row.effets || '',
        directions: row.directions || row.mode_emploi || '',
        createdAt: row.created_at || null,
        ...row 
     };
  } else if (table === 'ux_categories' || table === 'categories') {
     parsed = {
        name: row.name || '',
        slug: row.slug || '',
        icon: row.icon || '',
        description: row.description || '',
        imageUrl: row.image_url || row.imageUrl || null,
        image_url: row.image_url || row.imageUrl || null,
        createdAt: row.created_at || null,
        ...row
     };
  } else {
     parsed = { ...row };
     delete parsed.id;
     delete parsed.data;
  }
  for (const k in parsed) {
     if (typeof parsed[k] === 'string' && parsed[k].includes('T') && parsed[k].endsWith('Z')) {
        const date = new Date(parsed[k]);
        if (!isNaN(date.getTime())) parsed[k] = new MockTimestamp(date);
     }
  }
  return parsed;
};

// --- LOCAL CACHE & SYNC ENGINE (USER-SCOPED FOR STRICT ISOLATION) --- //
const getCacheKey = (table: string): string | null => {
  if (PUBLIC_CACHE_TABLES.has(table)) {
    return `db_cache_pub_${table}`;
  }
  const uid = activeCacheUid || auth.currentUser?.uid;
  if (!uid) return null;
  return `db_cache_u_${uid}_${table}`;
};

const getLocalStore = (table: string): Record<string, any> => {
  try {
    const key = getCacheKey(table);
    if (!key) return {};
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
};

const setLocalStoreItem = (table: string, id: string, docData: any) => {
  try {
    const key = getCacheKey(table);
    if (!key) return;
    const store = getLocalStore(table);
    store[id] = docData;
    localStorage.setItem(key, JSON.stringify(store));
  } catch (e) {}
};

const deleteLocalStoreItem = (table: string, id: string) => {
  try {
    const key = getCacheKey(table);
    if (!key) return;
    const store = getLocalStore(table);
    delete store[id];
    localStorage.setItem(key, JSON.stringify(store));
  } catch (e) {}
};

const dispatchLocalSync = (table: string) => {
  try {
    window.dispatchEvent(new CustomEvent(`supabase_local_sync_${table}`));
    window.dispatchEvent(new CustomEvent('supabase_local_sync_all'));
  } catch (e) {}
};

export const getDoc = async (docRef: any) => {
  let remoteSucceeded = false;
  try {
    const { data, error } = await supabase.from(docRef.table).select('*').eq('id', docRef.id).maybeSingle();
    if (!error) {
      remoteSucceeded = true;
      if (data) {
        const parsed = parseRecordData(docRef.table, data);
        // Remote Supabase data is authoritative — never let stale local cache override role/account fields
        const localStore = getLocalStore(docRef.table);
        const localData = localStore[docRef.id];
        const combined = docRef.table === 'users'
          ? parsed
          : (localData ? { ...localData, ...parsed } : parsed);
        setLocalStoreItem(docRef.table, docRef.id, combined);
        return {
          id: docRef.id,
          exists: () => true,
          data: () => combined
        };
      }
      // Remote explicitly confirmed document does not exist
      deleteLocalStoreItem(docRef.table, docRef.id);
      return {
        id: docRef.id,
        exists: () => false,
        data: () => undefined
      };
    }
  } catch (e) {}

  // Offline/network fallback ONLY when Supabase query failed
  if (!remoteSucceeded) {
    const localStore = getLocalStore(docRef.table);
    const localData = localStore[docRef.id];
    if (localData) {
      return {
        id: docRef.id,
        exists: () => true,
        data: () => localData
      };
    }
  }

  return {
    id: docRef.id,
    exists: () => false,
    data: () => undefined
  };
};

export const setDoc = async (docRef: any, documentData: any, options: { merge?: boolean } = {}) => {
  let finalData = { ...documentData };
  if (options.merge) {
    const existing = await getDoc(docRef);
    if (existing.exists()) {
      finalData = { ...existing.data(), ...documentData };
    }
  }

  let remoteError: any = null;
  try {
    const payload = toDatabaseRecord(docRef.table, docRef.id, finalData);
    const { error } = await supabase.from(docRef.table).upsert(payload as any);
    if (error) {
      remoteError = error;
      console.warn(`[Supabase setDoc error in ${docRef.table}]`, error.message);
    }
  } catch (e) {
    remoteError = e;
    console.warn(`[Supabase setDoc sync fallback] Saved locally in ${docRef.table}:`, e);
  }

  // For critical account records (users), do not silently pretend write succeeded when DB rejected it
  if (remoteError && docRef.table === 'users' && supabaseUrl !== 'https://placeholder.supabase.co') {
    const errMsg = String(remoteError?.message || remoteError || '');
    if (errMsg.toLowerCase().includes('row-level security') || errMsg.toLowerCase().includes('unauthorized') || errMsg.toLowerCase().includes('permission denied')) {
      throw new Error(errMsg);
    }
  }

  setLocalStoreItem(docRef.table, docRef.id, finalData);
  dispatchLocalSync(docRef.table);
};

export const updateDoc = async (docRef: any, documentData: any) => {
  const existing = await getDoc(docRef);
  let finalData = { ...documentData };
  if (existing.exists()) {
    finalData = { ...existing.data(), ...documentData };
  } else {
    const localStore = getLocalStore(docRef.table);
    if (localStore[docRef.id]) {
      finalData = { ...localStore[docRef.id], ...documentData };
    }
  }

  try {
    const payload = toDatabaseRecord(docRef.table, docRef.id, finalData);
    const { data: updated, error } = await supabase.from(docRef.table).update(payload as any).eq('id', docRef.id).select('id');
    if (error || !updated || updated.length === 0) {
      const { error: upsertErr } = await supabase.from(docRef.table).upsert(payload as any);
      if (upsertErr && docRef.table === 'users' && supabaseUrl !== 'https://placeholder.supabase.co') {
        const msg = String(upsertErr.message || '');
        if (msg.toLowerCase().includes('row-level security') || msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('permission denied')) {
          throw new Error(msg);
        }
      }
    }
  } catch (e: any) {
    if (docRef.table === 'users' && e?.message && (e.message.toLowerCase().includes('row-level security') || e.message.toLowerCase().includes('unauthorized'))) {
      throw e;
    }
    console.warn(`[Supabase updateDoc sync fallback] Updated locally in ${docRef.table}:`, e);
  }

  setLocalStoreItem(docRef.table, docRef.id, finalData);
  dispatchLocalSync(docRef.table);
};

export const deleteDoc = async (docRef: any) => {
  deleteLocalStoreItem(docRef.table, docRef.id);
  dispatchLocalSync(docRef.table);

  try {
    await supabase.from(docRef.table).delete().eq('id', docRef.id);
  } catch (e) {}
};

export const addDoc = async (collRef: any, documentData: any) => {
  const id = genId();
  const fullDocData = { ...documentData, id, createdAt: documentData.createdAt || new Date().toISOString() };
  setLocalStoreItem(collRef.table, id, fullDocData);
  dispatchLocalSync(collRef.table);

  try {
    const payload = toDatabaseRecord(collRef.table, id, fullDocData);
    const { error } = await supabase.from(collRef.table).insert(payload as any);
    if (error) {
      console.warn(`[Supabase insert warning in ${collRef.table}]`, error.message);
    }
  } catch (e) {
    console.warn(`[Supabase addDoc network fallback] Saved locally in ${collRef.table}:`, e);
  }

  return doc(db, collRef.table, id);
};

export const query = (collRef: any, ...constraints: any[]) => {
  return { type: 'query', table: collRef.table, constraints };
};

export const where = (field: string, op: string, val: any) => {
  return { type: 'where', field, op, val };
};

export const orderBy = (field: string, direction: 'asc' | 'desc' = 'asc') => {
  return { type: 'orderBy', field, direction };
};

export const limit = (n: number) => {
  return { type: 'limit', n };
};

export const getDocs = async (queryRef: any) => {
  let table = queryRef.table;
  const isUxCategory = table === 'ux_categories';
  const isStructured = ['products', 'ux_categories', 'produits_patients'].includes(table);
  
  let remoteData: any[] = [];
  let fetchSucceeded = false;

  try {
    let builder: any = supabase.from(table).select('*');
    
    if (queryRef.constraints) {
      for (const c of queryRef.constraints) {
        if (c.type === 'where') {
          let fieldName = `data->>${c.field}`;
          if (isStructured) {
            if (table === 'products') {
              if (c.field === 'pharmacyId') fieldName = 'pharmacy_id';
              else if (c.field === 'isGlobal') fieldName = 'is_global';
              else if (c.field === 'requiresPrescription') fieldName = 'is_prescription_required';
              else if (c.field === 'category') fieldName = 'ux_category_id';
              else if (c.field === 'name') fieldName = 'commercial_name';
              else if (c.field === 'description') fieldName = 'dci';
              else fieldName = c.field;
            } else {
              fieldName = c.field;
            }
          }
          
          if (c.op === '==') builder = builder.eq(fieldName, c.val);
          else if (c.op === '>') builder = builder.gt(fieldName, c.val);
          else if (c.op === '<') builder = builder.lt(fieldName, c.val);
          else if (c.op === '>=') builder = builder.gte(fieldName, c.val);
          else if (c.op === '<=') builder = builder.lte(fieldName, c.val);
          else if (c.op === '!=') builder = builder.neq(fieldName, c.val);
          else if (c.op === 'array-contains') {
            if (isStructured) {
              builder = builder.contains(fieldName, [c.val]);
            } else {
              builder = builder.contains(`data->${c.field}`, [c.val]);
            }
          }
          else if (c.op === 'in') builder = builder.in(fieldName, c.val);
        } else if (c.type === 'orderBy') {
          let fieldName = `data->>${c.field}`;
          if (isStructured) {
            if (table === 'products') {
               if (c.field === 'name') fieldName = 'commercial_name';
               else if (c.field === 'pharmacyId') fieldName = 'pharmacy_id';
               else fieldName = c.field;
            } else {
               fieldName = c.field;
            }
          }
          builder = builder.order(fieldName, { ascending: c.direction === 'asc' });
        } else if (c.type === 'limit') {
          builder = builder.limit(c.n);
        }
      }
    }

    const { data, error } = await builder;
    if (!error && Array.isArray(data)) {
      remoteData = data;
      fetchSucceeded = true;
    }
  } catch (e) {
    console.warn(`Supabase getDocs error for ${table}:`, e);
  }

  // Merge remote docs with local cache — remote always wins over stale local cache
  const localStore = getLocalStore(table);
  const docsMap = new Map<string, any>();

  if (fetchSucceeded) {
    remoteData.forEach((d: any) => {
      const parsed = parseRecordData(table, d);
      docsMap.set(d.id, {
        id: d.id,
        data: () => parsed,
        ref: { id: d.id }
      });
    });
  }

  // Only merge local items when offline/fetch failed, or for unsynced local-only rows on non-users tables
  if (!fetchSucceeded || table !== 'users') {
    Object.keys(localStore).forEach((id) => {
      const item = localStore[id];
      if (!item) return;

      // Check if matches where constraints
      let matches = true;
      if (queryRef.constraints) {
        for (const c of queryRef.constraints) {
          if (c.type === 'where') {
            let val = item[c.field];
            if (val === undefined && table === 'orders') {
              if (c.field === 'deliveryMethod') val = item.delivery_method || item.delivery_mode;
              else if (c.field === 'delivery_method') val = item.deliveryMethod || item.delivery_mode;
              else if (c.field === 'driverId') val = item.driver_id;
              else if (c.field === 'driver_id') val = item.driverId;
              else if (c.field === 'patientId') val = item.patient_id;
              else if (c.field === 'patient_id') val = item.patientId;
              else if (c.field === 'pharmacyId') val = item.pharmacy_id;
              else if (c.field === 'pharmacy_id') val = item.pharmacyId;
            }
            if (val === undefined && table === 'drivers') {
              if (c.field === 'isOnline') val = item.is_online;
              else if (c.field === 'is_online') val = item.isOnline;
            }
            if (c.op === '==' && val != c.val) matches = false;
            else if (c.op === 'in' && Array.isArray(c.val) && !c.val.includes(val)) matches = false;
            else if (c.op === '!=' && val == c.val) matches = false;
            else if (c.op === '>' && !(val > c.val)) matches = false;
            else if (c.op === '<' && !(val < c.val)) matches = false;
          }
        }
      }

      if (matches) {
        if (docsMap.has(id)) {
          // Authoritative remote data ALWAYS overrides local cache
          const remoteItem = docsMap.get(id).data();
          const merged = { ...item, ...remoteItem };
          docsMap.set(id, {
            id,
            data: () => merged,
            ref: { id }
          });
        } else if (!fetchSucceeded) {
          docsMap.set(id, {
            id,
            data: () => item,
            ref: { id }
          });
        }
      }
    });
  }

  let docs = Array.from(docsMap.values());

  // Apply sorting if specified
  const orderConstraint = queryRef.constraints?.find((c: any) => c.type === 'orderBy');
  if (orderConstraint) {
    const field = orderConstraint.field;
    const isAsc = orderConstraint.direction === 'asc';
    docs.sort((a, b) => {
      const aVal = a.data()?.[field] || '';
      const bVal = b.data()?.[field] || '';
      if (aVal < bVal) return isAsc ? -1 : 1;
      if (aVal > bVal) return isAsc ? 1 : -1;
      return 0;
    });
  }

  const limitConstraint = queryRef.constraints?.find((c: any) => c.type === 'limit');
  if (limitConstraint && limitConstraint.n > 0) {
    docs = docs.slice(0, limitConstraint.n);
  }

  return { 
    docs: docs as any[], 
    empty: docs.length === 0, 
    size: docs.length,
    forEach: (cb: any) => docs.forEach(cb),
    docChanges: () => docs.map((doc: any) => ({ type: 'added', doc }))
  };
};

export const onSnapshot = (queryRef: any, callback: any, errorCallback?: any) => {
  const table = queryRef.table;
  let prevDocs: Map<string, any> = new Map();

  const fetchAndNotify = async () => {
    try {
      if (queryRef.type === 'doc') {
         const snap = await getDoc(queryRef);
         callback(snap);
         return;
      }
      
      const snap = await getDocs(queryRef);
      const newDocsMap = new Map();
      const changes: any[] = [];
      
      snap.docs.forEach((doc: any) => {
         newDocsMap.set(doc.id, doc);
         if (!prevDocs.has(doc.id)) {
            changes.push({ type: 'added', doc });
         } else {
            const prevDoc = prevDocs.get(doc.id);
            if (JSON.stringify(prevDoc.data()) !== JSON.stringify(doc.data())) {
               changes.push({ type: 'modified', doc });
            }
         }
      });
      
      prevDocs.forEach((doc: any, id: string) => {
         if (!newDocsMap.has(id)) {
            changes.push({ type: 'removed', doc });
         }
      });
      
      prevDocs = newDocsMap;
      
      const snapshotWithChanges = {
        ...snap,
        docChanges: () => changes
      };
      
      callback(snapshotWithChanges);
    } catch (e) {
      if (errorCallback) errorCallback(e);
      else console.error(e);
    }
  };

  fetchAndNotify();

  const handleLocalSync = () => {
    fetchAndNotify();
  };

  window.addEventListener(`supabase_local_sync_${table}`, handleLocalSync);
  window.addEventListener('supabase_local_sync_all', handleLocalSync);

  const channel = supabase.channel(`public:${table}-${Math.random()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
      fetchAndNotify();
    })
    .subscribe();

  return () => {
    window.removeEventListener(`supabase_local_sync_${table}`, handleLocalSync);
    window.removeEventListener('supabase_local_sync_all', handleLocalSync);
    supabase.removeChannel(channel);
  };
};

// --- STORAGE --- //
export const storage = { type: 'storage' };
export const getStorage = () => storage;

export const ref = (storageObj: any, path: string) => {
  return { type: 'ref', path };
};

export const uploadBytesResumable = (storageRef: any, file: File | Blob): any => {
  const parts = storageRef.path.split('/');
  let bucketName = parts.length > 1 ? parts[0] : 'main'; 
  let objectPath = parts.length > 1 ? parts.slice(1).join('/') : storageRef.path;
  
  const knownBuckets = ['images', 'drivers', 'pharmacies', 'profiles', 'products', 'prescriptions', 'settings'];
  if (!knownBuckets.includes(bucketName)) {
      bucketName = 'images';
      objectPath = storageRef.path;
  }
  
  const listeners: any = { state_changed: [] };
  
  const task: any = {
    on: (evt: string, ...args: any[]) => {
      if (typeof evt === 'string' && evt === 'state_changed') {
         if(typeof args[0] === 'function') listeners.state_changed.push({ progress: args[0], error: args[1], complete: args[2] });
         else listeners.state_changed.push({ progress: null, error: args[1], complete: args[2] });
      } else {
         listeners.state_changed.push({ progress: null, error: args[0], complete: args[1] });
      }
    },
    snapshot: { ref: storageRef },
    ref: storageRef
  };

  const uploadPromise = new Promise(async (resolve, reject) => {
    try {
      if (supabaseUrl === 'https://placeholder.supabase.co') {
         return reject(new Error("Supabase is not configured. Please supply VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY."));
      }

      const { error } = await supabase.storage.from(bucketName).upload(objectPath, file, {
        upsert: true
      });
      if (error) {
        console.warn("Storage upload error:", error);
        listeners.state_changed.forEach((l:any) => l.error && l.error(new Error(error.message)));
        return reject(new Error(error.message));
      }
      listeners.state_changed.forEach((l:any) => l.complete && l.complete());
      resolve({ ref: storageRef, snapshot: { ref: storageRef } });
    } catch(e: any) {
      console.warn("Storage upload exception:", e);
      listeners.state_changed.forEach((l:any) => l.error && l.error(e));
      reject(e);
    }
  });

  task.then = uploadPromise.then.bind(uploadPromise);
  task.catch = uploadPromise.catch.bind(uploadPromise);
  task.finally = uploadPromise.finally.bind(uploadPromise);

  return task;
};

export const getDownloadURL = async (storageRef: any) => {
  const parts = storageRef.path.split('/');
  let bucketName = parts.length > 1 ? parts[0] : 'main'; 
  let objectPath = parts.length > 1 ? parts.slice(1).join('/') : storageRef.path;

  const knownBuckets = ['images', 'drivers', 'pharmacies', 'profiles', 'products', 'prescriptions', 'settings'];
  if (!knownBuckets.includes(bucketName)) {
      bucketName = 'images';
      objectPath = storageRef.path;
  }

  if ([''].includes(bucketName)) {
    try {
      const { data, error } = await supabase.storage.from(bucketName).createSignedUrl(objectPath, 31536000); // 1 year
      if (error) {
        console.warn("Error creating signed URL, using placeholder:", error);
        return `https://via.placeholder.com/800x600.png?text=${encodeURIComponent(bucketName)}`;
      }
      return data?.signedUrl || '';
    } catch (err) {
      console.warn("Failed to create signed URL (possibly missing bucket or CORS), using placeholder:", err);
      return `https://via.placeholder.com/800x600.png?text=${encodeURIComponent(bucketName)}`;
    }
  }

  if (supabaseUrl === 'https://placeholder.supabase.co') {
    throw new Error("Supabase is not configured. Please supply VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }

  const { data } = supabase.storage.from(bucketName).getPublicUrl(objectPath);
  return data.publicUrl;
};

// Types & Utilities
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}
export const handleFirestoreError = (error: any, opType: any, path: any) => {
  console.error("Supabase Adapter Error:", opType, path, error);
};
