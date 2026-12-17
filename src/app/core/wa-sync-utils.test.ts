import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearChatUnreadOptimistically,
  extractWaMessageDetails,
  isDisplayableWaJid,
  isPhantomContactOnlyChat,
  normalizeWaJid,
  normalizeWaTimestampMs,
  resolveUnreadCountWithReadGuard,
  unwrapWaMessageContent,
} from './wa-sync-utils';

test('normalizeWaJid and isDisplayableWaJid normalize devices, hosted accounts, and reject broadcasts', () => {
  assert.equal(normalizeWaJid('6281234567890:1@s.whatsapp.net'), '6281234567890@s.whatsapp.net');
  assert.equal(normalizeWaJid('6281234567890_0:2@hosted'), '6281234567890@s.whatsapp.net');
  assert.equal(normalizeWaJid('149044827557923:1@hosted.lid'), '149044827557923@lid');
  assert.equal(normalizeWaJid('6281234567890@c.us'), '6281234567890@s.whatsapp.net');
  assert.equal(normalizeWaJid('120363000111222@g.us'), '120363000111222@g.us');

  assert.equal(isDisplayableWaJid('6281234567890@s.whatsapp.net'), true);
  assert.equal(isDisplayableWaJid('120363000111222@g.us'), true);
  assert.equal(isDisplayableWaJid('149044827557923@lid'), true);
  assert.equal(isDisplayableWaJid('status@broadcast'), false);
  assert.equal(isDisplayableWaJid('12345@newsletter'), false);
  assert.equal(isDisplayableWaJid('0@c.us'), false);
});

test('unwrapWaMessageContent and extractWaMessageDetails extract nested, interactive, edited, and revoked messages', () => {
  const nestedImage = {
    ephemeralMessage: {
      message: {
        viewOnceMessageV2: {
          message: {
            imageMessage: {
              caption: 'Bukti daftar OSN',
              mimetype: 'image/jpeg',
            },
          },
        },
      },
    },
  };
  const unwrapped = unwrapWaMessageContent(nestedImage);
  assert.ok(unwrapped?.['imageMessage']);
  const imgDetails = extractWaMessageDetails({ message: nestedImage });
  assert.equal(imgDetails.mediaType, 'image');
  assert.equal(imgDetails.caption, 'Bukti daftar OSN');
  assert.equal(imgDetails.text, '[Foto] Bukti daftar OSN');

  const interactiveMsg = {
    message: {
      interactiveMessage: {
        header: { title: 'Verifikasi Akun' },
        body: { text: 'Kode OTP Anda adalah 123456' },
      },
    },
  };
  const intDetails = extractWaMessageDetails(interactiveMsg);
  assert.equal(intDetails.text.includes('Verifikasi Akun'), true);
  assert.equal(intDetails.text.includes('Kode OTP Anda adalah 123456'), true);

  const revokeMsg = {
    message: {
      protocolMessage: {
        type: 0,
        key: { id: 'MSG-OLD-1' },
      },
    },
  };
  const revDetails = extractWaMessageDetails(revokeMsg);
  assert.equal(revDetails.isRevoke, true);
  assert.equal(revDetails.revokeTargetId, 'MSG-OLD-1');

  const editMsg = {
    message: {
      protocolMessage: {
        type: 14,
        key: { id: 'MSG-ORIG-1' },
        timestampMs: 1794981000000,
        editedMessage: {
          conversation: 'Pesan sudah diperbarui',
        },
      },
    },
  };
  const editDetails = extractWaMessageDetails(editMsg);
  assert.equal(editDetails.isEdit, true);
  assert.equal(editDetails.editTargetId, 'MSG-ORIG-1');
  assert.equal(editDetails.text, 'Pesan sudah diperbarui');
  assert.equal(editDetails.editedTimestampMs, 1794981000000);

  const missedCall = extractWaMessageDetails({ messageStubType: 40 });
  assert.equal(missedCall.text, '📞 Panggilan suara tak terjawab');

  const ptvMsg = extractWaMessageDetails({
    message: { ptvMessage: { caption: 'Video catatan', mimetype: 'video/mp4' } },
  });
  assert.equal(ptvMsg.mediaType, 'video');
  assert.equal(ptvMsg.text, '[Pesan Video] Video catatan');
});

test('isPhantomContactOnlyChat identifies address-book-only contacts while keeping real chats, unread chats, and groups', () => {
  assert.equal(
    isPhantomContactOnlyChat(
      {
        jid: '62811111111@s.whatsapp.net',
        name: 'Kontak Tersimpan',
        unreadCount: 0,
        lastTimestamp: 0,
        isGroup: false,
      },
      0,
    ),
    true,
  );

  assert.equal(
    isPhantomContactOnlyChat(
      {
        jid: '628999800123@s.whatsapp.net',
        unreadCount: 1,
        lastTimestamp: 1794229080000,
        isGroup: false,
      },
      0,
    ),
    false,
  );

  assert.equal(
    isPhantomContactOnlyChat(
      {
        jid: '1203630001@g.us',
        name: 'Grup OSN',
        unreadCount: 0,
        lastTimestamp: 0,
        isGroup: true,
      },
      0,
    ),
    false,
  );

  assert.equal(normalizeWaTimestampMs(1794980784), 1794980784000);
});

test('resolveUnreadCountWithReadGuard prevents stale sync from restoring unread badge while allowing genuinely newer messages', () => {
  const markedReadAt = 1_795_000_000_000;

  // Stale history/upsert with timestamp <= markedReadAt stays 0
  assert.equal(
    resolveUnreadCountWithReadGuard({
      incomingUnread: 3,
      existingUnread: 0,
      lastMarkedReadAtMs: markedReadAt,
      effectiveTimestampMs: markedReadAt - 5_000,
    }),
    0,
  );

  // Genuine newer incoming message (> markedReadAt) surfaces unread badge again
  assert.equal(
    resolveUnreadCountWithReadGuard({
      incomingUnread: 1,
      existingUnread: 0,
      lastMarkedReadAtMs: markedReadAt,
      effectiveTimestampMs: markedReadAt + 3_000,
    }),
    1,
  );

  // Explicit 0 from WhatsApp always clears unread
  assert.equal(
    resolveUnreadCountWithReadGuard({
      incomingUnread: 0,
      existingUnread: 4,
      lastMarkedReadAtMs: 0,
      effectiveTimestampMs: markedReadAt,
    }),
    0,
  );
});

test('clearChatUnreadOptimistically immediately clears unreadCount only on the opened chat', () => {
  const chats = [
    {
      jid: '6281111111111@s.whatsapp.net',
      name: 'Wali A',
      phoneNumber: '+6281111111111',
      isGroup: false,
      profilePicUrl: null,
      lastMessage: 'Halo',
      lastSender: 'user' as const,
      lastTimestamp: 1000,
      unreadCount: 2,
    },
    {
      jid: '6282222222222@s.whatsapp.net',
      name: 'Wali B',
      phoneNumber: '+6282222222222',
      isGroup: false,
      profilePicUrl: null,
      lastMessage: 'Info daftar',
      lastSender: 'user' as const,
      lastTimestamp: 2000,
      unreadCount: 5,
    },
  ];

  const updated = clearChatUnreadOptimistically(chats, '6282222222222@s.whatsapp.net');
  assert.equal(updated[0].unreadCount, 2);
  assert.equal(updated[1].unreadCount, 0);
});
