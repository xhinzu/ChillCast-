/**
 * Pure ICY metadata parser & byte-stream stripper.
 * Decodes StreamTitle with UTF-8 and Latin-1 fallback, and strips metadata blocks
 * across arbitrary chunk boundaries so audio decoders never glitch.
 */

export interface ParsedIcyTitle {
  artist?: string;
  title: string;
  raw: string;
}

export function decodeIcyText(bytes: Uint8Array): string {
  // Trim trailing NUL bytes
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  const trimmed = bytes.subarray(0, end);
  if (trimmed.length === 0) return '';

  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(trimmed);
    return utf8;
  } catch {
    // Latin-1 fallback
    let out = '';
    for (let i = 0; i < trimmed.length; i++) {
      out += String.fromCharCode(trimmed[i]);
    }
    return out;
  }
}

export function extractStreamTitleFromIcyBlock(metaText: string): ParsedIcyTitle | null {
  if (!metaText) return null;
  const match = /StreamTitle\s*=\s*(['"])(.*?)\1\s*(?:;|$)/i.exec(metaText);
  if (!match) return null;
  const raw = match[2].trim();
  if (!raw) return null;

  const sepIdx = raw.indexOf(' - ');
  if (sepIdx > 0) {
    const artist = raw.slice(0, sepIdx).trim();
    const title = raw.slice(sepIdx + 3).trim();
    if (title) return { artist, title, raw };
  }
  return { title: raw, raw };
}

export interface IcyStripperState {
  metaint: number;
  audioBytesRemaining: number;
  readingMetaLength: boolean;
  metaBytesRemaining: number;
  metaBuffer: number[];
}

export function createIcyStripperState(metaint: number): IcyStripperState {
  return {
    metaint,
    audioBytesRemaining: metaint,
    readingMetaLength: false,
    metaBytesRemaining: 0,
    metaBuffer: [],
  };
}

export function stripIcyMetadataChunk(
  chunk: Uint8Array,
  state: IcyStripperState
): { audioBytes: Uint8Array; titles: ParsedIcyTitle[] } {
  if (state.metaint <= 0) {
    return { audioBytes: chunk, titles: [] };
  }

  const audioOut: number[] = [];
  const titles: ParsedIcyTitle[] = [];
  let idx = 0;

  while (idx < chunk.length) {
    if (state.readingMetaLength) {
      const lenByte = chunk[idx++];
      const metaLen = lenByte * 16;
      state.readingMetaLength = false;
      if (metaLen === 0) {
        state.audioBytesRemaining = state.metaint;
      } else {
        state.metaBytesRemaining = metaLen;
        state.metaBuffer = [];
      }
      continue;
    }

    if (state.metaBytesRemaining > 0) {
      const take = Math.min(state.metaBytesRemaining, chunk.length - idx);
      for (let k = 0; k < take; k++) {
        state.metaBuffer.push(chunk[idx + k]);
      }
      idx += take;
      state.metaBytesRemaining -= take;

      if (state.metaBytesRemaining === 0) {
        const text = decodeIcyText(new Uint8Array(state.metaBuffer));
        const parsed = extractStreamTitleFromIcyBlock(text);
        if (parsed) titles.push(parsed);
        state.metaBuffer = [];
        state.audioBytesRemaining = state.metaint;
      }
      continue;
    }

    const takeAudio = Math.min(state.audioBytesRemaining, chunk.length - idx);
    for (let k = 0; k < takeAudio; k++) {
      audioOut.push(chunk[idx + k]);
    }
    idx += takeAudio;
    state.audioBytesRemaining -= takeAudio;

    if (state.audioBytesRemaining === 0) {
      state.readingMetaLength = true;
    }
  }

  return { audioBytes: new Uint8Array(audioOut), titles };
}

