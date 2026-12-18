import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit as firestoreLimit,
  onSnapshot
} from 'firebase/firestore';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  signInWithPopup
} from 'firebase/auth';
import { auth, db, googleProvider } from './firebaseClient';
import {
  Member,
  Post,
  TrainingResource,
  AppNotification,
  ClusterVictory,
  DiscussionMessage,
  Comment
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const storageService = {
  // --- AUTHENTIFICATION ---
  getCurrentUser: async (): Promise<Member | null> => {
    return new Promise((resolve) => {
      const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
        unsubscribe();
        if (firebaseUser) {
          try {
            const userDoc = await getDoc(doc(db, 'members', firebaseUser.uid));
            if (userDoc.exists()) {
              resolve({ id: userDoc.id, ...userDoc.data() } as Member);
            } else {
              const newMember: Member = {
                id: firebaseUser.uid,
                name: firebaseUser.displayName || 'Utilisatrice',
                email: firebaseUser.email || '',
                avatar:
                  firebaseUser.photoURL ||
                  `https://ui-avatars.com/api/?name=${encodeURIComponent(firebaseUser.displayName || 'User')}&background=random`,
                joinedDate: new Date().toLocaleDateString(),
                status: 'En Formation',
                trainingProgress: 0,
                badges: ['Nouvelle'],
                role: 'MEMBER',
                completedTrainings: [],
                businessName: '',
                phone: '',
                sector: '',
                location: { lat: -4.4419, lng: 15.2663, address: '', city: 'Kinshasa' }
              };
              await setDoc(doc(db, 'members', firebaseUser.uid), newMember);
              resolve(newMember);
            }
          } catch (e) {
            console.error('Error fetching user profile', e);
            resolve(null);
          }
        } else {
          resolve(null);
        }
      });
    });
  },

  login: async (email: string, password?: string): Promise<Member | null> => {
    if (!password) {
      throw new Error('Mot de passe requis pour la connexion par email');
    }
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const userDoc = await getDoc(doc(db, 'members', userCredential.user.uid));
    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() } as Member;
    }
    throw new Error('Profil utilisateur introuvable');
  },

  signInWithGoogle: async (): Promise<Member | null> => {
    const userCredential = await signInWithPopup(auth, googleProvider);
    const userDoc = await getDoc(doc(db, 'members', userCredential.user.uid));

    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() } as Member;
    } else {
      const newMember: Member = {
        id: userCredential.user.uid,
        name: userCredential.user.displayName || 'Utilisatrice Google',
        email: userCredential.user.email || '',
        avatar:
          userCredential.user.photoURL ||
          `https://ui-avatars.com/api/?name=${encodeURIComponent(userCredential.user.displayName || 'User')}`,
        joinedDate: new Date().toLocaleDateString(),
        status: 'En Formation',
        trainingProgress: 0,
        badges: ['Nouvelle'],
        role: 'MEMBER',
        completedTrainings: [],
        businessName: '',
        phone: '',
        sector: '',
        location: { lat: -4.4419, lng: 15.2663, address: '', city: 'Kinshasa' }
      };
      await setDoc(doc(db, 'members', userCredential.user.uid), newMember);
      return newMember;
    }
  },

  register: async (
    userData: Partial<Member> & { city?: string; address?: string; password?: string }
  ): Promise<Member> => {
    if (!userData.email || !userData.password) throw new Error('Email et mot de passe requis');

    const userCredential = await createUserWithEmailAndPassword(auth, userData.email, userData.password);

    const newUser: Member = {
      id: userCredential.user.uid,
      name: userData.name || 'Utilisatrice',
      email: userData.email,
      businessName: userData.businessName || '',
      phone: userData.phone || '',
      sector: userData.sector || '',
      location: {
        lat: -4.4419 + (Math.random() - 0.5) * 0.01,
        lng: 15.2663 + (Math.random() - 0.5) * 0.01,
        address: userData.address || '',
        city: userData.city || 'Kinshasa'
      },
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name || 'User')}&background=random`,
      joinedDate: new Date().toLocaleDateString(),
      status: 'En Formation',
      trainingProgress: 0,
      badges: ['Nouvelle'],
      role: userData.role || 'MEMBER',
      completedTrainings: []
    };

    await setDoc(doc(db, 'members', userCredential.user.uid), newUser);
    return newUser;
  },

  logout: async () => {
    await signOut(auth);
  },

  getAuth: () => auth,

  getUserData: async (uid: string): Promise<Member | null> => {
    try {
      const userDoc = await getDoc(doc(db, 'members', uid));
      return userDoc.exists() ? ({ id: userDoc.id, ...userDoc.data() } as Member) : null;
    } catch (e) {
      console.error('Error fetching user data', e);
      return null;
    }
  },

  // --- POSTS ---
  getPosts: async (): Promise<Post[]> => {
    const path = 'posts';
    try {
      const q = query(collection(db, path), orderBy('timestamp', 'desc'), firestoreLimit(100));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) } as Post));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addPost: async (post: Post): Promise<void> => {
    const path = 'posts';
    const newPostData = {
      ...post,
      likes: 0,
      comments: 0,
      likedBy: [],
      timestamp: new Date().toISOString(),
    };
    const { id, ...dataToSave } = newPostData;
    if (dataToSave.image === undefined) {
      delete dataToSave.image;
    }
    try {
      await addDoc(collection(db, path), dataToSave);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  deletePost: async (postId: string): Promise<void> => {
    const path = `posts/${postId}`;
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  updatePost: async (post: Post): Promise<void> => {
    const path = `posts/${post.id}`;
    const { id, ...dataToUpdate } = post;
    try {
      await updateDoc(doc(db, 'posts', id), dataToUpdate as any);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  // --- MEMBRES ---
  getAllMembers: async (): Promise<Member[]> => {
    const path = 'members';
    try {
      const q = query(collection(db, path), firestoreLimit(200));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Member));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  updateUser: async (userId: string, updates: any): Promise<Member | null> => {
    const path = `members/${userId}`;
    try {
      const userRef = doc(db, 'members', userId);
      await updateDoc(userRef, updates);
      const updatedDoc = await getDoc(userRef);
      return updatedDoc.exists() ? ({ id: updatedDoc.id, ...updatedDoc.data() } as Member) : null;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  updateUserLocation: async (userId: string, coords: any, details: any) => {
    await storageService.updateUser(userId, { location: { ...coords, ...details } });
  },

  // --- FORMATIONS ---
  getTrainings: async (): Promise<TrainingResource[]> => {
    const path = 'trainings';
    try {
      const q = query(collection(db, path), firestoreLimit(100));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as TrainingResource));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addTraining: async (training: TrainingResource): Promise<void> => {
    const path = 'trainings';
    const { id, ...data } = training;
    try {
      await addDoc(collection(db, path), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  markTrainingCompleted: async (userId: string, trainingId: string) => {
    const path = `members/${userId}`;
    try {
      const userDoc = await getDoc(doc(db, 'members', userId));
      if (userDoc.exists()) {
        const userData = userDoc.data() as Member;
        const completed = userData.completedTrainings || [];
        if (!completed.includes(trainingId)) {
          await updateDoc(doc(db, 'members', userId), {
            completedTrainings: [...completed, trainingId]
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  // --- COMMENTAIRES ---
  getCommentsForPost: async (postId: string): Promise<Comment[]> => {
    const path = 'comments';
    try {
      const q = query(collection(db, path), where('postId', '==', postId), firestoreLimit(100));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) } as Comment));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addComment: async (postId: string, content: string, authorId: string) => {
    const path = 'comments';
    try {
      const userDoc = await getDoc(doc(db, 'members', authorId));
      const authorName = userDoc.exists() ? userDoc.data().name : 'Membre';

      const newComment = {
        postId,
        authorId,
        authorName,
        content,
        timestamp: new Date().toISOString()
      };

      await addDoc(collection(db, path), newComment);

      try {
        const postRef = doc(db, 'posts', postId);
        const postSnap = await getDoc(postRef);
        if (postSnap.exists()) {
          await updateDoc(postRef, { comments: (postSnap.data().comments || 0) + 1 });
        }
      } catch (countErr) {
        console.warn('Could not update post comment count:', countErr);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  // --- DISCUSSION GÉNÉRALE & PRIVÉE ---
  getDiscussionMessages: async (limitCount = 30, targetId: string = 'group', currentUserId?: string) => {
    const path = 'messages';
    try {
      let q;
      if (targetId === 'group') {
        q = query(
          collection(db, path),
          where('recipientId', '==', 'group'),
          orderBy('timestamp', 'desc'),
          firestoreLimit(limitCount)
        );
      } else {
        q = query(
          collection(db, path),
          where('recipientId', 'in', [targetId, currentUserId]),
          orderBy('timestamp', 'desc'),
          firestoreLimit(limitCount)
        );
      }

      const snapshot = await getDocs(q);
      let msgs = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) } as DiscussionMessage));

      if (targetId !== 'group' && currentUserId) {
        msgs = msgs.filter(
          (m) =>
            (m.authorId === currentUserId && m.recipientId === targetId) ||
            (m.authorId === targetId && m.recipientId === currentUserId)
        );
      }

      return msgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeToMessages: (
    targetId: string,
    currentUserId: string,
    callback: (messages: DiscussionMessage[]) => void
  ) => {
    if (!auth.currentUser || !currentUserId) {
      return () => {};
    }
    const path = 'messages';
    let q;
    if (targetId === 'group') {
      q = query(
        collection(db, path),
        where('recipientId', '==', 'group'),
        orderBy('timestamp', 'desc'),
        firestoreLimit(50)
      );
    } else {
      q = query(
        collection(db, path),
        where('recipientId', 'in', [targetId, currentUserId]),
        orderBy('timestamp', 'desc'),
        firestoreLimit(50)
      );
    }

    return onSnapshot(
      q,
      (snapshot) => {
        let msgs = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...(docSnap.data() as any) } as DiscussionMessage));
        if (targetId !== 'group') {
          msgs = msgs.filter(
            (m) =>
              (m.authorId === currentUserId && m.recipientId === targetId) ||
              (m.authorId === targetId && m.recipientId === currentUserId)
          );
        }
        callback(msgs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()));
      },
      (error) => {
        console.error('Messaging Subscribe Error (may need index):', error);
      }
    );
  },

  markAsRead: async (targetId: string, currentUserId: string) => {
    const path = 'messages';
    try {
      const q = query(
        collection(db, path),
        where('recipientId', '==', currentUserId),
        where('authorId', '==', targetId),
        firestoreLimit(50)
      );

      const snapshot = await getDocs(q);
      const batchPromises = snapshot.docs.map((messageDoc) => {
        const data = messageDoc.data() as DiscussionMessage;
        const readBy = data.readBy || [];
        if (!readBy.includes(currentUserId)) {
          return updateDoc(doc(db, path, messageDoc.id), {
            readBy: [...readBy, currentUserId]
          });
        }
        return Promise.resolve();
      });

      await Promise.all(batchPromises);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  getUnreadCounts: (currentUserId: string, callback: (counts: Record<string, number>) => void) => {
    if (!auth.currentUser || !currentUserId) {
      return () => {};
    }
    const path = 'messages';
    const q = query(
      collection(db, path),
      where('recipientId', 'in', [currentUserId, 'group']),
      orderBy('timestamp', 'desc'),
      firestoreLimit(100)
    );

    return onSnapshot(
      q,
      (snapshot) => {
        const counts: Record<string, number> = {};
        snapshot.docs.forEach((docSnap) => {
          const msg = docSnap.data() as DiscussionMessage;
          const readBy = msg.readBy || [];
          if (msg.authorId !== currentUserId && !readBy.includes(currentUserId)) {
            const key = msg.recipientId === 'group' ? 'group' : msg.authorId;
            counts[key] = (counts[key] || 0) + 1;
          }
        });
        callback(counts);
      },
      (error) => {
        console.error('Unread Counts Error (may need index):', error);
      }
    );
  },

  addDiscussionMessage: async (msgData: { authorId: string; content: string; recipientId?: string }) => {
    const path = 'messages';
    try {
      const userDoc = await getDoc(doc(db, 'members', msgData.authorId));
      const userData = userDoc.exists() ? (userDoc.data() as Member) : null;

      const newMsg = {
        authorId: msgData.authorId,
        authorName: userData?.name || 'Membre',
        authorAvatar: userData?.avatar || '',
        content: msgData.content,
        recipientId: msgData.recipientId || 'group',
        readBy: [msgData.authorId],
        timestamp: new Date().toISOString(),
        displayTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      const docRef = await addDoc(collection(db, path), newMsg);
      return { id: docRef.id, ...newMsg } as DiscussionMessage;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  deleteDiscussionMessage: async (msgId: string) => {
    const path = `messages/${msgId}`;
    try {
      await deleteDoc(doc(db, 'messages', msgId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // --- LOGIQUE ADMIN ---
  getNotifications: async (): Promise<AppNotification[]> => {
    const path = 'notifications';
    try {
      const q = query(collection(db, path), firestoreLimit(50));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as unknown as AppNotification));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addNotification: async (notification: AppNotification) => {
    const path = 'notifications';
    const { id, ...data } = notification as any;
    try {
      await addDoc(collection(db, path), data);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  getStrategicGoals: async (): Promise<any[]> => {
    const path = 'goals';
    try {
      const q = query(collection(db, path), firestoreLimit(50));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addStrategicGoal: async (text: string) => {
    const path = 'goals';
    try {
      await addDoc(collection(db, path), { text, isCompleted: false });
      return storageService.getStrategicGoals();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  toggleStrategicGoal: async (id: string) => {
    const path = `goals/${id}`;
    try {
      const goalRef = doc(db, 'goals', id);
      const goalSnap = await getDoc(goalRef);
      if (goalSnap.exists()) {
        await updateDoc(goalRef, { isCompleted: !goalSnap.data().isCompleted });
      }
      return storageService.getStrategicGoals();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  deleteStrategicGoal: async (id: string) => {
    const path = `goals/${id}`;
    try {
      await deleteDoc(doc(db, 'goals', id));
      return storageService.getStrategicGoals();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  getVictories: async (): Promise<ClusterVictory[]> => {
    const path = 'victories';
    try {
      const q = query(collection(db, path), firestoreLimit(50));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as ClusterVictory));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addVictory: async (v: ClusterVictory) => {
    const path = 'victories';
    const { id, ...data } = v as any;
    try {
      await addDoc(collection(db, path), data);
      return storageService.getVictories();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  updateVictory: async (id: string, data: any) => {
    const path = `victories/${id}`;
    try {
      await updateDoc(doc(db, 'victories', id), data);
      return storageService.getVictories();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  deleteVictory: async (id: string) => {
    const path = `victories/${id}`;
    try {
      await deleteDoc(doc(db, 'victories', id));
      return storageService.getVictories();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  saveFcmToken: async (userId: string, token: string): Promise<void> => {
    try {
      const userRef = doc(db, 'members', userId);
      await updateDoc(userRef, { fcmToken: token });
    } catch (error) {
      console.error('Error saving FCM token', error);
    }
  }
};
