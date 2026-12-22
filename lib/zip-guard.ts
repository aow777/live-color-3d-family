import { inflateRawSync } from "node:zlib";

const MAX_ZIP_ENTRIES = 64;
const MAX_ZIP_ENTRY_BYTES = 8 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 32 * 1024 * 1024;

function u16(bytes: Uint8Array, offset: number) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function u32(bytes: Uint8Array, offset: number) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

export function assertZipExpansion(bytes: Uint8Array) {
  if (bytes.byteLength < 22) throw new Error("This 3MF is not a readable zip.");
  let eocd = -1;
  const start = Math.max(0, bytes.byteLength - 22 - 65535);
  for (let i = bytes.byteLength - 22; i >= start; i--) {
    if (u32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This 3MF is not a readable zip.");
  const entries = u16(bytes, eocd + 10);
  const centralSize = u32(bytes, eocd + 12);
  const centralOffset = u32(bytes, eocd + 16);
  if (entries > MAX_ZIP_ENTRIES) throw new Error("This 3MF has too many files inside.");
  if (centralOffset + centralSize > bytes.byteLength) throw new Error("This 3MF is not a readable zip.");

  let cursor = centralOffset;
  let total = 0;
  for (let i = 0; i < entries; i++) {
    if (cursor + 46 > bytes.byteLength || u32(bytes, cursor) !== 0x02014b50) {
      throw new Error("This 3MF is not a readable zip.");
    }
    const method = u16(bytes, cursor + 10);
    const compressed = u32(bytes, cursor + 20);
    const uncompressed = u32(bytes, cursor + 24);
    const nameLen = u16(bytes, cursor + 28);
    const extraLen = u16(bytes, cursor + 30);
    const commentLen = u16(bytes, cursor + 32);
    const localOffset = u32(bytes, cursor + 42);
    if (uncompressed > MAX_ZIP_ENTRY_BYTES) throw new Error("This 3MF expands too far to open safely.");
    total += uncompressed;
    if (total > MAX_ZIP_TOTAL_BYTES) throw new Error("This 3MF expands too far to open safely.");
    if (localOffset + 30 > bytes.byteLength || u32(bytes, localOffset) !== 0x04034b50) {
      throw new Error("This 3MF is not a readable zip.");
    }
    const localName = u16(bytes, localOffset + 26);
    const localExtra = u16(bytes, localOffset + 28);
    const dataStart = localOffset + 30 + localName + localExtra;
    const dataEnd = dataStart + compressed;
    if (dataEnd > bytes.byteLength) throw new Error("This 3MF is not a readable zip.");
    const payload = bytes.subarray(dataStart, dataEnd);
    let expanded = payload.byteLength;
    if (method === 8) {
      try {
        expanded = inflateRawSync(payload, { maxOutputLength: MAX_ZIP_ENTRY_BYTES }).byteLength;
      } catch {
        throw new Error("This 3MF expands too far to open safely.");
      }
    } else if (method !== 0) {
      throw new Error("This 3MF uses a compression method the shop can't open.");
    }
    if (expanded > MAX_ZIP_ENTRY_BYTES) throw new Error("This 3MF expands too far to open safely.");
    cursor += 46 + nameLen + extraLen + commentLen;
  }
}
