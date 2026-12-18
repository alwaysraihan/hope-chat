/**
 * HopeChat 2.0 sample data switch. Every MOCK(backend) adapter in this folder
 * returns its sample data only when this is true, so release builds never
 * show fake updates, alerts or files to real users. Flip per feature to the
 * real call once the backend ships (see docs/hopechat-2.0-backend-guide.md).
 */
export const V2_MOCKS_ENABLED: boolean = __DEV__;
