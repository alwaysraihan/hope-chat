import { cancelUpload, finishUpload, getUploadPercent, setUploadProgress, startUpload } from '../src/services/v2/uploadProgress';

describe('upload progress', () => {
  it('reports whole percents, never backwards, and aborts on cancel', () => {
    const signal = startUpload('m1');
    expect(getUploadPercent('m1')).toBe(0);
    setUploadProgress('m1', 0.426);
    setUploadProgress('m1', 0.2);
    expect(getUploadPercent('m1')).toBe(42);
    cancelUpload('m1');
    expect(signal.aborted).toBe(true);
    expect(getUploadPercent('m1')).toBeNull();
  });

  it('cannot be cancelled once finished', () => {
    const signal = startUpload('m2');
    finishUpload('m2');
    cancelUpload('m2');
    expect(signal.aborted).toBe(false);
  });
});
