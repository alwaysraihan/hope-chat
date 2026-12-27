#import <React/RCTViewManager.h>
#import <UIKit/UIKit.h>

/** Frosted glass: what is behind the view shows through, blurred. `dark` follows the app's own theme, not the phone's. */
@interface HopeGlassView : UIVisualEffectView
@property (nonatomic, assign) BOOL dark;
@end

@implementation HopeGlassView
- (instancetype)init {
  if (self = [super initWithEffect:[UIBlurEffect effectWithStyle:UIBlurEffectStyleSystemThinMaterialLight]]) {
    self.userInteractionEnabled = NO;
  }
  return self;
}
- (void)setDark:(BOOL)dark {
  _dark = dark;
  self.effect = [UIBlurEffect effectWithStyle:dark ? UIBlurEffectStyleSystemThinMaterialDark : UIBlurEffectStyleSystemThinMaterialLight];
}
@end

@interface HopeGlassManager : RCTViewManager
@end

@implementation HopeGlassManager
RCT_EXPORT_MODULE(HopeGlass)
RCT_EXPORT_VIEW_PROPERTY(dark, BOOL)
- (UIView *)view { return [HopeGlassView new]; }
@end
