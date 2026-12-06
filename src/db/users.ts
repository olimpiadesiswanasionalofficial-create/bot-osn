import { db, isSqlConfigured } from './index.js';
import { users } from './schema.js';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
) {
  if (!isSqlConfigured()) {
    return {
      id: 0,
      uid,
      email,
      displayName: displayName || email.split('@')[0] || 'Peserta OSN',
      role: 'participant',
      bidang: 'Matematika',
      school: 'SMA Negeri 1',
      whatsappNumber: '+6281200000000',
      createdAt: new Date(),
    };
  }

  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || email.split('@')[0] || 'Peserta OSN',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName ? { displayName } : {}),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to upsert user in Cloud SQL:', error);
    throw new Error('Gagal menyinkronkan profil pengguna ke database.', {
      cause: error,
    });
  }
}
