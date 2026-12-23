#import <React/RCTBridgeModule.h>

/** JS access to HopeChatSecure.swift (used by src/services/e2ee/encryptedMedia.ts and secureStore.ts). */
@interface RCT_EXTERN_MODULE(HopeChatSecure, NSObject)
RCT_EXTERN_METHOD(encryptFile:(NSString *)from to:(NSString *)to key:(NSString *)key
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(decryptFile:(NSString *)from to:(NSString *)to key:(NSString *)key
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(readPart:(NSString *)path at:(double)at length:(double)length
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(writePart:(NSString *)path at:(double)at data:(NSString *)data
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(stretch:(NSString *)secret salt:(NSString *)salt rounds:(double)rounds
                  resolver:(RCTPromiseResolveBlock)resolve rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(syncedKey:(NSString *)account value:(NSString *)value)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(curveShared:(NSString *)priv pub:(NSString *)pub)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(curveVerify:(NSString *)signature message:(NSString *)message pub:(NSString *)pub)
RCT_EXTERN__BLOCKING_SYNCHRONOUS_METHOD(storeKey)
@end
