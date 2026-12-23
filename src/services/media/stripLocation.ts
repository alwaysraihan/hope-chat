/**
 * Remove the place a photo or video was taken from a file, in place and without re-encoding. The server does this for
 * ordinary uploads; it cannot open an encrypted one, so the phone has to do it first.
 *   JPEG  the GPS block and any XMP text (which can repeat it) are blanked; the rotation tag stays
 *   MP4/MOV  the `udta` and `meta` boxes, where cameras write the position, become empty `free` boxes
 */
import { NativeModules } from 'react-native';
import RNFS from 'react-native-fs';

export type FileIO = {
  size: number;
  read(at: number, length: number): Promise<Uint8Array>;
  write(at: number, bytes: Uint8Array): Promise<void>;
};

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

async function blank(io: FileIO, at: number, length: number): Promise<void> {
  for (let done = 0; done < length; done += 65536) {
    await io.write(at + done, new Uint8Array(Math.min(65536, length - done)));
  }
}

/** Blank the GPS directory of a TIFF block (EXIF). */
export function blankGps(tiff: Uint8Array): boolean {
  if (tiff.length < 8) return false;
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const le = ascii(tiff, 0, 2) === 'II';
  const ifd = v.getUint32(4, le);
  if (ifd + 2 > tiff.length) return false;
  const sizes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
  for (let i = 0, n = v.getUint16(ifd, le); i < n; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > tiff.length) return false;
    if (v.getUint16(e, le) !== 0x8825) continue;
    const gps = v.getUint32(e + 8, le);
    if (gps + 2 <= tiff.length) {
      const count = v.getUint16(gps, le);
      for (let j = 0; j < count; j++) {
        const g = gps + 2 + j * 12;
        if (g + 12 > tiff.length) break;
        const bytes = (sizes[v.getUint16(g + 2, le)] ?? 1) * v.getUint32(g + 4, le);
        if (bytes > 4) {
          const at = v.getUint32(g + 8, le);
          tiff.fill(0, Math.min(at, tiff.length), Math.min(at + bytes, tiff.length));
        }
      }
      tiff.fill(0, gps, Math.min(gps + 2 + count * 12, tiff.length));
    }
    // The pointer itself: an empty directory at the same place is a valid, empty GPS block.
    return true;
  }
  return false;
}

async function jpeg(io: FileIO): Promise<void> {
  let at = 2;
  while (at + 4 <= io.size) {
    const h = await io.read(at, 4);
    if (h[0] !== 0xff || h[1] === 0xda) return; // picture data starts
    const length = (h[2]! << 8) | h[3]!;
    if (length < 2) return;
    if (h[1] === 0xe1) {
      const body = await io.read(at + 4, length - 2);
      if (ascii(body, 0, 6) === 'Exif\0\0') {
        if (blankGps(body.subarray(6))) await io.write(at + 4, body);
      } else if (ascii(body, 0, 28) === 'http://ns.adobe.com/xap/1.0/' || ascii(body, 0, 28) === 'http://ns.adobe.com/xmp/exte') {
        await blank(io, at + 4, length - 2);
      }
    }
    at += 2 + length;
  }
}

async function mp4(io: FileIO, from: number, to: number, inside: string): Promise<void> {
  let at = from;
  while (at + 8 <= to) {
    const h = await io.read(at, 16);
    const v = new DataView(h.buffer, h.byteOffset, h.byteLength);
    let size = v.getUint32(0);
    let head = 8;
    const type = ascii(h, 4, 4);
    if (size === 1 && h.length >= 16) {
      size = v.getUint32(8) * 2 ** 32 + v.getUint32(12);
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head || at + size > to) return;
    if (type === 'udta' || (type === 'meta' && inside !== 'stbl')) {
      await blank(io, at + head, size - head);
      await io.write(at + 4, new Uint8Array([0x66, 0x72, 0x65, 0x65])); // "free"
    } else if (type === 'moov' || type === 'trak') await mp4(io, at + head, at + size, type);
    at += size;
  }
}

export async function stripLocationFrom(io: FileIO): Promise<void> {
  const h = await io.read(0, 12);
  if (h[0] === 0xff && h[1] === 0xd8) await jpeg(io);
  else if (ascii(h, 4, 4) === 'ftyp' && !/^(heic|heix|mif1|msf1|heim|heis|avif)/.test(ascii(h, 8, 4))) await mp4(io, 0, io.size, '');
}

export async function stripLocation(path: string): Promise<void> {
  const size = Number((await RNFS.stat(path)).size);
  if (size < 16) return;
  const parts = NativeModules.HopeChatSecure as {
    readPart(path: string, at: number, length: number): Promise<string>;
    writePart(path: string, at: number, data: string): Promise<boolean>;
  };
  await stripLocationFrom({
    size,
    async read(at, length) {
      const bin = atob(await parts.readPart(path, at, Math.min(length, size - at)));
      return Uint8Array.from(bin, c => c.charCodeAt(0));
    },
    async write(at, bytes) {
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      await parts.writePart(path, at, btoa(s));
    },
  });
}
