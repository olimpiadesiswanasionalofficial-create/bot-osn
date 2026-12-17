import type { RealWaChatItem, RealWaMessageItem } from './osn-models';

export interface WaChatMetaRecord {
  jid: string;
  name?: string;
  unreadCount: number;
  lastTimestamp: number;
  isGroup: boolean;
}

export interface ExtractedWaMessageDetails {
  text: string;
  caption: string | null;
  mediaType: RealWaMessageItem['mediaType'];
  mimeType: string | null;
  fileName?: string;
  thumbnailDataUrl: string | null;
  isRevoke?: boolean;
  revokeTargetId?: string;
  isEdit?: boolean;
  editTargetId?: string;
  editedTimestampMs?: number;
}

export function normalizeWaTimestampMs(ts: unknown): number {
  if (!ts) return Date.now();
  let num = 0;
  if (typeof ts === 'number') {
    num = ts;
  } else if (typeof ts === 'bigint') {
    num = Number(ts);
  } else if (typeof ts === 'object' && ts !== null && 'toNumber' in ts) {
    num = (ts as { toNumber: () => number }).toNumber();
  } else {
    num = Number(ts) || 0;
  }
  if (!num || Number.isNaN(num)) return Date.now();
  return num < 1e12 ? num * 1000 : num;
}

export function normalizeWaJid(jid: string | undefined | null): string {
  if (!jid || typeof jid !== 'string') return '';
  const trimmed = jid.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx < 0) return trimmed;
  const rawUser = trimmed.slice(0, atIdx);
  const rawServer = trimmed.slice(atIdx + 1);

  if (rawServer === 'g.us' || rawServer === 'broadcast' || rawServer === 'newsletter') {
    return `${rawUser}@${rawServer}`;
  }

  const withoutDevice = rawUser.split(':')[0] ?? rawUser;
  const withoutAgent = withoutDevice.split('_')[0] ?? withoutDevice;

  let server = rawServer;
  if (rawServer === 'c.us' || rawServer === 'hosted') {
    server = 's.whatsapp.net';
  } else if (rawServer === 'hosted.lid') {
    server = 'lid';
  }

  return `${withoutAgent}@${server}`;
}

export function isDisplayableWaJid(jid: string | undefined | null): jid is string {
  if (!jid) return false;
  const norm = normalizeWaJid(jid);
  if (
    !norm ||
    norm === 'status@broadcast' ||
    norm === '0@s.whatsapp.net' ||
    norm === 'server@s.whatsapp.net' ||
    norm.endsWith('@broadcast') ||
    norm.endsWith('@newsletter') ||
    norm.endsWith('@bot')
  ) {
    return false;
  }
  return (
    norm.endsWith('@s.whatsapp.net') ||
    norm.endsWith('@g.us') ||
    norm.endsWith('@lid')
  );
}

export function thumbBytesToDataUrl(rawThumb: unknown): string | null {
  if (!rawThumb) return null;
  try {
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(rawThumb)) {
      return `data:image/jpeg;base64,${rawThumb.toString('base64')}`;
    }
    if (rawThumb instanceof Uint8Array && rawThumb.length > 0) {
      const b64 =
        typeof Buffer !== 'undefined'
          ? Buffer.from(rawThumb).toString('base64')
          : '';
      return b64 ? `data:image/jpeg;base64,${b64}` : null;
    }
    if (typeof rawThumb === 'string' && rawThumb.length > 0) {
      return rawThumb.startsWith('data:')
        ? rawThumb
        : `data:image/jpeg;base64,${rawThumb}`;
    }
    // Handle JSON-deserialized Uint8Array/Buffer objects: { type: 'Buffer', data: [...] }
    if (
      typeof rawThumb === 'object' &&
      rawThumb !== null &&
      'data' in rawThumb &&
      Array.isArray((rawThumb as { data: unknown }).data) &&
      typeof Buffer !== 'undefined'
    ) {
      const buf = Buffer.from((rawThumb as { data: number[] }).data);
      if (buf.length > 0) {
        return `data:image/jpeg;base64,${buf.toString('base64')}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function unwrapWaMessageContent(content: Record<string, any> | undefined | null): Record<string, any> | undefined {
  if (!content || typeof content !== 'object') return undefined;
  let current = content;
  for (let i = 0; i < 6; i++) {
    const innerWrapper =
      current['ephemeralMessage'] ||
      current['viewOnceMessage'] ||
      current['viewOnceMessageV2'] ||
      current['viewOnceMessageV2Extension'] ||
      current['documentWithCaptionMessage'] ||
      current['editedMessage'] ||
      current['associatedChildMessage'] ||
      current['botInvokeMessage'] ||
      current['groupStatusMessage'] ||
      current['groupStatusMessageV2'] ||
      current['deviceSentMessage'];

    if (innerWrapper && typeof innerWrapper === 'object' && innerWrapper['message']) {
      current = innerWrapper['message'];
      continue;
    }
    break;
  }
  return current;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extractWaMessageDetails(msg: Record<string, any>): ExtractedWaMessageDetails {
  const empty: ExtractedWaMessageDetails = {
    text: '',
    caption: null,
    mediaType: null,
    mimeType: null,
    thumbnailDataUrl: null,
  };

  const stubType = typeof msg['messageStubType'] === 'number' ? msg['messageStubType'] : null;
  const rawContent = msg['message'] as Record<string, unknown> | undefined | null;

  if (!rawContent) {
    if (stubType === 1) {
      return {
        ...empty,
        text: '🚫 Pesan ini telah dihapus',
        isRevoke: true,
        revokeTargetId: msg['key']?.['id'],
      };
    }
    if (stubType === 2) {
      return {
        ...empty,
        text: '🔒 Pesan terenkripsi (sedang disinkronkan dari perangkat)',
      };
    }
    if (stubType === 40 || stubType === 45) {
      return { ...empty, text: '📞 Panggilan suara tak terjawab' };
    }
    if (stubType === 41 || stubType === 46) {
      return { ...empty, text: '📹 Panggilan video tak terjawab' };
    }
    return empty;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const inner = unwrapWaMessageContent(rawContent as Record<string, any>);
  if (!inner) return empty;

  const protoMsg = inner['protocolMessage'];
  if (protoMsg && typeof protoMsg === 'object') {
    const pType = protoMsg['type'];
    if (pType === 0) {
      return {
        ...empty,
        text: '🚫 Pesan ini telah dihapus',
        isRevoke: true,
        revokeTargetId: protoMsg['key']?.['id'] || undefined,
      };
    }
    if (pType === 14 && protoMsg['editedMessage']) {
      const editedMeta = extractWaMessageDetails({
        key: msg['key'],
        message: protoMsg['editedMessage'],
        messageTimestamp: msg['messageTimestamp'],
      });
      return {
        ...editedMeta,
        isEdit: true,
        editTargetId: protoMsg['key']?.['id'] || undefined,
        editedTimestampMs: protoMsg['timestampMs']
          ? normalizeWaTimestampMs(protoMsg['timestampMs'])
          : undefined,
      };
    }
    // Other protocol control messages (HISTORY_SYNC_NOTIFICATION, APP_STATE_SYNC_KEY_SHARE, etc.)
    return empty;
  }

  if (typeof inner['conversation'] === 'string' && inner['conversation']) {
    return { ...empty, text: inner['conversation'] };
  }
  if (inner['extendedTextMessage']?.['text']) {
    return { ...empty, text: String(inner['extendedTextMessage']['text']) };
  }
  if (inner['imageMessage']) {
    const img = inner['imageMessage'];
    const caption = img['caption'] ? String(img['caption']) : null;
    return {
      text: caption ? `[Foto] ${caption}` : '[Foto]',
      caption,
      mediaType: 'image',
      mimeType: img['mimetype'] || 'image/jpeg',
      thumbnailDataUrl: thumbBytesToDataUrl(img['jpegThumbnail']),
    };
  }
  const vid = inner['videoMessage'] || inner['ptvMessage'];
  if (vid) {
    const caption = vid['caption'] ? String(vid['caption']) : null;
    const label = inner['ptvMessage'] ? '[Pesan Video]' : '[Video]';
    return {
      text: caption ? `${label} ${caption}` : label,
      caption,
      mediaType: 'video',
      mimeType: vid['mimetype'] || 'video/mp4',
      thumbnailDataUrl: thumbBytesToDataUrl(vid['jpegThumbnail']),
    };
  }
  const sticker = inner['stickerMessage'] || inner['lottieStickerMessage']?.['message']?.['stickerMessage'];
  if (sticker) {
    return {
      text: '[Stiker]',
      caption: null,
      mediaType: 'sticker',
      mimeType: sticker['mimetype'] || 'image/webp',
      thumbnailDataUrl: thumbBytesToDataUrl(sticker['pngThumbnail']),
    };
  }
  if (inner['audioMessage']) {
    const aud = inner['audioMessage'];
    return {
      text: aud['ptt'] ? '[Pesan Suara]' : '[Audio]',
      caption: null,
      mediaType: 'audio',
      mimeType: aud['mimetype'] || 'audio/ogg',
      thumbnailDataUrl: null,
    };
  }
  if (inner['documentMessage']) {
    const doc = inner['documentMessage'];
    const fileName = String(doc['fileName'] || 'Dokumen');
    return {
      text: `[Dokumen] ${fileName}`,
      caption: doc['caption'] ? String(doc['caption']) : fileName,
      mediaType: 'document',
      mimeType: doc['mimetype'] || 'application/octet-stream',
      fileName,
      thumbnailDataUrl: thumbBytesToDataUrl(doc['jpegThumbnail']),
    };
  }
  if (inner['locationMessage']) {
    const loc = inner['locationMessage'];
    return {
      text: loc['name'] ? `[Lokasi] ${loc['name']}` : '[Lokasi]',
      caption: loc['address'] || null,
      mediaType: 'location',
      mimeType: null,
      thumbnailDataUrl: thumbBytesToDataUrl(loc['jpegThumbnail']),
    };
  }
  if (inner['liveLocationMessage']) {
    const loc = inner['liveLocationMessage'];
    return {
      text: loc['caption'] ? `[Lokasi Live] ${loc['caption']}` : '[Lokasi Live]',
      caption: loc['caption'] || null,
      mediaType: 'location',
      mimeType: null,
      thumbnailDataUrl: thumbBytesToDataUrl(loc['jpegThumbnail']),
    };
  }
  if (inner['contactMessage']) {
    return {
      ...empty,
      text: `[Kontak] ${inner['contactMessage']['displayName'] || 'Kontak'}`,
      mediaType: 'contact',
    };
  }
  if (inner['contactsArrayMessage']) {
    const count = Array.isArray(inner['contactsArrayMessage']['contacts'])
      ? inner['contactsArrayMessage']['contacts'].length
      : 1;
    return {
      ...empty,
      text: `[${count} Kontak] ${inner['contactsArrayMessage']['displayName'] || ''}`.trim(),
      mediaType: 'contact',
    };
  }
  if (inner['buttonsResponseMessage']?.['selectedDisplayText']) {
    return { ...empty, text: String(inner['buttonsResponseMessage']['selectedDisplayText']) };
  }
  if (inner['templateButtonReplyMessage']?.['selectedDisplayText']) {
    return { ...empty, text: String(inner['templateButtonReplyMessage']['selectedDisplayText']) };
  }
  if (inner['listResponseMessage']?.['title']) {
    return { ...empty, text: String(inner['listResponseMessage']['title']) };
  }
  if (inner['interactiveResponseMessage']) {
    const ir = inner['interactiveResponseMessage'];
    const bodyText = ir['body']?.['text'] || ir['nativeFlowResponseMessage']?.['paramsJson'];
    return { ...empty, text: bodyText ? String(bodyText) : '[Balasan Interaktif]' };
  }
  if (inner['buttonsMessage']) {
    const bm = inner['buttonsMessage'];
    const txt = bm['contentText'] || bm['text'] || bm['headerType'];
    return { ...empty, text: txt ? String(txt) : '[Pesan Tombol]' };
  }
  if (inner['listMessage']) {
    const lm = inner['listMessage'];
    const txt = [lm['title'], lm['description']].filter(Boolean).join('\n');
    return { ...empty, text: txt || '[Pesan Daftar]' };
  }
  if (inner['templateMessage']) {
    const tm = inner['templateMessage'];
    const hyd =
      tm['hydratedTemplate'] ||
      tm['hydratedFourRowTemplate'] ||
      tm['fourRowTemplate'];
    if (hyd) {
      if (hyd['imageMessage']) {
        const caption = hyd['hydratedContentText'] || hyd['caption'] || null;
        return {
          text: caption ? `[Foto] ${caption}` : '[Foto Template]',
          caption,
          mediaType: 'image',
          mimeType: hyd['imageMessage']['mimetype'] || 'image/jpeg',
          thumbnailDataUrl: thumbBytesToDataUrl(hyd['imageMessage']['jpegThumbnail']),
        };
      }
      const txt = [
        hyd['hydratedTitleText'],
        hyd['hydratedContentText'],
        hyd['hydratedFooterText'],
      ]
        .filter(Boolean)
        .join('\n');
      if (txt) return { ...empty, text: txt };
    }
    return { ...empty, text: '[Pesan Template]' };
  }
  if (inner['interactiveMessage']) {
    const im = inner['interactiveMessage'];
    const headerTitle = im['header']?.['title'];
    const bodyText = im['body']?.['text'];
    const footerText = im['footer']?.['text'];
    const parts = [headerTitle, bodyText, footerText].filter(Boolean).map(String);
    if (im['header']?.['imageMessage']) {
      const caption = parts.join('\n') || null;
      return {
        text: caption ? `[Foto] ${caption}` : '[Foto Interaktif]',
        caption,
        mediaType: 'image',
        mimeType: im['header']['imageMessage']['mimetype'] || 'image/jpeg',
        thumbnailDataUrl: thumbBytesToDataUrl(im['header']['imageMessage']['jpegThumbnail']),
      };
    }
    return { ...empty, text: parts.join('\n') || '[Pesan Bisnis / Interaktif]' };
  }
  if (inner['orderMessage']) {
    const om = inner['orderMessage'];
    return {
      ...empty,
      text: om['message'] ? `[Pesanan] ${om['message']}` : `[Pesanan #${om['orderId'] || ''}]`.trim(),
    };
  }
  if (inner['productMessage']) {
    const pm = inner['productMessage']?.['product'];
    return {
      ...empty,
      text: pm?.['title'] ? `[Produk] ${pm['title']}` : '[Produk WhatsApp]',
    };
  }
  if (inner['eventMessage']) {
    const em = inner['eventMessage'];
    return { ...empty, text: `[Acara] ${em['name'] || 'Undangan Acara'}` };
  }
  if (inner['albumMessage']) {
    return { ...empty, text: '[Album Media]' };
  }
  const poll =
    inner['pollCreationMessage'] ||
    inner['pollCreationMessageV2'] ||
    inner['pollCreationMessageV3'];
  if (poll?.['name']) {
    return { ...empty, text: `[Polling] ${poll['name']}` };
  }
  if (inner['reactionMessage']?.['text']) {
    return { ...empty, text: `[Reaksi] ${inner['reactionMessage']['text']}` };
  }
  if (inner['call']) {
    return { ...empty, text: '📞 Panggilan WhatsApp' };
  }

  return empty;
}

export function isPhantomContactOnlyChat(
  meta: WaChatMetaRecord,
  messageCount: number,
): boolean {
  return (
    !meta.isGroup &&
    meta.lastTimestamp <= 0 &&
    meta.unreadCount === 0 &&
    messageCount === 0
  );
}

export function resolveUnreadCountWithReadGuard(params: {
  incomingUnread?: number;
  existingUnread?: number;
  lastMarkedReadAtMs?: number;
  effectiveTimestampMs?: number;
}): number {
  const {
    incomingUnread,
    existingUnread = 0,
    lastMarkedReadAtMs = 0,
    effectiveTimestampMs = 0,
  } = params;

  let rawUnread =
    typeof incomingUnread === 'number'
      ? incomingUnread < 0
        ? 1
        : incomingUnread
      : Math.max(0, existingUnread);

  if (incomingUnread === 0) {
    return 0;
  }

  if (lastMarkedReadAtMs > 0 && rawUnread > 0 && effectiveTimestampMs <= lastMarkedReadAtMs) {
    rawUnread = 0;
  }

  return Math.max(0, rawUnread);
}

export function clearChatUnreadOptimistically(
  chats: readonly RealWaChatItem[],
  targetJid: string,
): RealWaChatItem[] {
  const cleanTarget = normalizeWaJid(targetJid);
  if (!cleanTarget) return [...chats];
  let changed = false;
  const next = chats.map((chat) => {
    const cleanChatJid = normalizeWaJid(chat.jid);
    if ((chat.jid === targetJid || cleanChatJid === cleanTarget) && chat.unreadCount > 0) {
      changed = true;
      return { ...chat, unreadCount: 0 };
    }
    return chat;
  });
  return changed ? next : [...chats];
}
