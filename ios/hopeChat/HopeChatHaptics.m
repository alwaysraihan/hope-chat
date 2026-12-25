#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

/** Short taps under the finger. React Native's Vibration can only make a long buzz on iPhone. JS: src/ui/haptics.ts. */
@interface HopeChatHaptics : NSObject <RCTBridgeModule>
@end

@implementation HopeChatHaptics

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup { return NO; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

/** kind: "select", "light", "medium" or "success". The phone's own System Haptics setting is respected. */
RCT_EXPORT_METHOD(play:(NSString *)kind) {
  if ([kind isEqualToString:@"select"]) {
    [[UISelectionFeedbackGenerator new] selectionChanged];
  } else if ([kind isEqualToString:@"success"]) {
    [[UINotificationFeedbackGenerator new] notificationOccurred:UINotificationFeedbackTypeSuccess];
  } else {
    UIImpactFeedbackStyle style = [kind isEqualToString:@"medium"] ? UIImpactFeedbackStyleMedium : UIImpactFeedbackStyleLight;
    [[[UIImpactFeedbackGenerator alloc] initWithStyle:style] impactOccurred];
  }
}

@end
