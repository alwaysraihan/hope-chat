#import <React/RCTBridgeModule.h>

/** JS access to HopeChatKeyVault.swift (used by src/services/notifications/nseKeys.ts). */
@interface RCT_EXTERN_MODULE(HopeChatKeyVault, NSObject)
RCT_EXTERN_METHOD(save:(NSString *)json)
RCT_EXTERN_METHOD(clear)
@end
