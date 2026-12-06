# Security Specification — OSN Bot & Command Center

## 1. Data Invariants
1. Dokumen `/users/{userId}` berisi PII (`email`, `whatsappNumber`) dan hanya dapat dibaca/ditulis oleh pemilik (`request.auth.uid == userId`) atau admin terverifikasi (`email_verified == true`). Pengguna tidak dapat menetapkan role `admin` pada profilnya sendiri.
2. Semua entri `/leaderboard_public/{entryId}` harus terikat ke `ownerUid == request.auth.uid` saat pembuatan, tidak boleh menyimpan PII, dan harus memiliki skor serta persentase dalam batas wajar (`0 <= accuracyPct <= 100`).
3. Semua laporan skor `/score_events/{eventId}` bersifat append-only untuk pemilik (`ownerUid == request.auth.uid`) dan `createdAt == request.time`.
4. Semua log `/bot_sessions/{messageId}` hanya dapat diakses dan dibuat oleh pemilik (`ownerUid == request.auth.uid`).
5. Jadwal `/competitions/{competitionId}` yang berstatus terminal `Selesai` terkunci dari pembaruan non-admin.
6. Field `createdAt` dan `ownerUid` bersifat immutable setelah pembuatan.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read on `/users/u1`**: Request tanpa `request.auth` -> ditolak.
2. **Cross-User PII Read on `/users/u2` as `u1`**: `u1` membaca profil `u2` -> ditolak.
3. **Self-Assigned Admin Role on `/users/u1`**: Payload `{ role: "admin" }` saat create -> ditolak.
4. **Shadow Ghost Field on `/users/u1`**: Payload menyertakan field tak terdaftar `{ isVerified: true }` -> ditolak `hasOnly`.
5. **Unverified Email Spoofing Admin**: Token dengan email admin tapi `email_verified: false` -> ditolak.
6. **Oversized ID Poisoning**: Document ID > 128 karakter atau mengandung `/` / spasi -> ditolak `isValidId`.
7. **Forged `ownerUid` on `/score_events/ev1`**: `u1` mengirim `ownerUid: "u2"` -> ditolak.
8. **Backdated Timestamp on `/score_events/ev1`**: `createdAt` tidak sama dengan `request.time` -> ditolak.
9. **Out-of-Bounds Accuracy on `/leaderboard_public/lb1`**: `accuracyPct: 250` -> ditolak.
10. **Blanket List Query on `/score_events` as non-owner**: Query tanpa filter `ownerUid == uid` -> ditolak Pillar 8.
11. **Post-Terminal Edit on `/competitions/c1`**: Non-admin mengubah jadwal yang sudah berstatus `Selesai` -> ditolak.
12. **Immutable Owner Tampering on Update**: Mengubah `ownerUid` atau `createdAt` saat update `/competitions/c1` -> ditolak.
