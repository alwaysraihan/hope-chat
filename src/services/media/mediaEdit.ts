import { Image, NativeModules, Platform } from 'react-native';
import PhotoEditor from '@baronha/react-native-photo-editor';
import ImageCropPicker from 'react-native-image-crop-picker';
import VideoTrim, { cleanFiles, showEditor } from 'react-native-video-trim';

/** Same sticker set as Hopenity's post editor. */
const STICKERS = Array.from({ length: 82 - 10 + 1 }, (_, i) => `https://hopenity.nikolacdn.com/landing/icons/image%20${i + 10}.png`);

const asFileUri = (p: string) => (/^[a-z]+:\/\//i.test(p) ? p : `file://${p}`);

/**
 * iOS won't present a controller over one that is still animating (the picker
 * closing, a sheet opening): the call then never returns. Let it settle first.
 */
async function settle(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  await new Promise<void>(r => setTimeout(r, 350));
}

const cancelled = (e: unknown) => /cancel/i.test(String((e as { code?: string; message?: string })?.code ?? (e as Error)?.message ?? ''));

/** Draw, text, stickers and filters (and crop on iOS). Null when the user backs out. */
export async function editPhoto(uri: string): Promise<string | null> {
  await settle();
  try {
    const out = await PhotoEditor.open({ path: asFileUri(uri), stickers: STICKERS });
    return out ? asFileUri(String(out)) : null;
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

/** Free crop and rotate at the photo's own resolution. Null when the user backs out. */
export async function cropPhoto(uri: string): Promise<string | null> {
  const src = asFileUri(uri);
  const size = await new Promise<{ width: number; height: number } | null>(resolve =>
    Image.getSize(src, (width, height) => resolve({ width, height }), () => resolve(null)),
  );
  await settle();
  try {
    const out = await ImageCropPicker.openCropper({
      path: src,
      mediaType: 'photo',
      freeStyleCropEnabled: true,
      // Without these the cropper scales the result down to 200 x 200.
      width: size?.width ?? 1600,
      height: size?.height ?? 1600,
      cropperToolbarTitle: 'Crop',
      cropperChooseText: 'Done',
      cropperCancelText: 'Cancel',
      compressImageQuality: 0.92,
    });
    return out?.path ? asFileUri(out.path) : null;
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

/**
 * False only where the trimmer's FFmpeg has no library for the CPU (32-bit x86; arm64, armv7 and
 * x86_64 emulators are covered), because tapping Done there would close the app. Native side:
 * HopeChatVideoTrimSupport. An older native build without the module counts as supported.
 */
export function canTrimVideo(): boolean {
  if (Platform.OS !== 'android') return true;
  const mod = NativeModules.HopeChatVideoTrimSupport as { ffmpegAvailable?: boolean } | undefined;
  return mod?.ffmpegAvailable !== false;
}

/** Trim a video in the full-screen trimmer. Null when the user backs out. */
export async function trimVideo(uri: string): Promise<string | null> {
  if (!canTrimVideo()) throw new Error('Video trimming is not available on this device.');
  await settle();
  return new Promise<string | null>((resolve, reject) => {
    const subs: Array<{ remove: () => void }> = [];
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      subs.forEach(s => s.remove());
      fn();
    };
    subs.push(
      VideoTrim.onFinishTrimming((e: { outputPath?: string }) =>
        finish(() => (e?.outputPath ? resolve(asFileUri(e.outputPath)) : reject(new Error('Could not trim the video.')))),
      ),
      VideoTrim.onCancelTrimming(() => finish(() => resolve(null))),
      VideoTrim.onCancel(() => finish(() => resolve(null))),
      VideoTrim.onError((e: { message?: string }) => finish(() => reject(new Error(e?.message ?? 'Could not trim the video.')))),
    );
    try {
      showEditor(asFileUri(uri), {
        type: 'video',
        minDuration: 1000,
        headerText: 'Trim',
        cancelButtonText: 'Cancel',
        saveButtonText: 'Done',
        enableCancelDialog: false,
        enableSaveDialog: false,
        closeWhenFinish: true,
        saveToPhoto: false,
        openDocumentsOnFinish: false,
        openShareSheetOnFinish: false,
        trimmerColor: '#FF4E8C',
        handleIconColor: '#FFFFFF',
      });
    } catch (e) {
      finish(() => reject(e));
    }
  });
}

let cleared = false;
/**
 * The trimmer always writes to Documents, which is never cleared by the system.
 * Once per launch, before anything new is trimmed, its old outputs are deleted:
 * by then every upload that read them has finished or been abandoned.
 */
export function clearOldTrims(): void {
  if (cleared) return;
  cleared = true;
  cleanFiles().catch(() => {});
}
