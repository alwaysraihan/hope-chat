#import <AVFoundation/AVFoundation.h>
#import <AudioToolbox/AudioToolbox.h>
#import <CallKit/CallKit.h>

#import <React/RCTBridgeModule.h>

@interface HopeChatCallRingtone : NSObject <RCTBridgeModule>
@end

@implementation HopeChatCallRingtone

RCT_EXPORT_MODULE(HopeChatCallRingtone);

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

static NSTimer *hopeChatRingTimer = nil;
static NSTimer *hopeChatOutgoingRingbackTimer = nil;
static AVAudioPlayer *hopeChatRingtonePlayer = nil;
static AVAudioPlayer *hopeChatRingbackPlayer = nil;
static CXCallObserver *hopeChatCallObserver = nil;

static AVAudioPlayer *HopeChatLoopPlayer(NSString *name, float volume)
{
  NSURL *url = [[NSBundle mainBundle] URLForResource:name withExtension:@"caf"];
  if (url == nil) return nil;
  AVAudioPlayer *player = [[AVAudioPlayer alloc] initWithContentsOfURL:url error:nil];
  player.numberOfLoops = -1;
  player.volume = volume;
  return player;
}

/* CallKit plays the person's own ringtone for VoIP calls; never ring twice. */
static BOOL HopeChatCallKitIsRinging(void)
{
  for (CXCall *call in hopeChatCallObserver.calls) {
    if (!call.isOutgoing && !call.hasConnected && !call.hasEnded) return YES;
  }
  return NO;
}

/* Stops the ringtone only. The session is released only while it is still the
   one set for ringing: a call (PlayAndRecord) is never touched. */
static void HopeChatStopRingtonePlayer(void)
{
  if (hopeChatRingtonePlayer == nil) return;
  [hopeChatRingtonePlayer stop];
  hopeChatRingtonePlayer = nil;
  AVAudioSession *session = [AVAudioSession sharedInstance];
  if ([session.category isEqualToString:AVAudioSessionCategorySoloAmbient]) {
    [session setActive:NO
           withOptions:AVAudioSessionSetActiveOptionNotifyOthersOnDeactivation
                 error:nil];
  }
}

static void HopeChatStopRingbackPlayer(void)
{
  [hopeChatRingbackPlayer stop];
  hopeChatRingbackPlayer = nil;
}

/* Apps cannot play the person's own ringtone, so without CallKit this is a plain telephone bell. */
static void HopeChatStartRingtonePlayer(void)
{
  if (hopeChatRingtonePlayer != nil || HopeChatCallKitIsRinging()) return;
  AVAudioSession *session = [AVAudioSession sharedInstance];
  // SoloAmbient follows the silent switch, like a ringtone.
  if (![session.category isEqualToString:AVAudioSessionCategoryPlayAndRecord]) {
    [session setCategory:AVAudioSessionCategorySoloAmbient error:nil];
    [session setActive:YES error:nil];
  }
  hopeChatRingtonePlayer = HopeChatLoopPlayer(@"hc_ringtone", 1.0f);
  [hopeChatRingtonePlayer play];
}

RCT_EXPORT_METHOD(startIncomingRingtone)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [hopeChatOutgoingRingbackTimer invalidate];
    hopeChatOutgoingRingbackTimer = nil;
    HopeChatStopRingbackPlayer();
    [hopeChatRingTimer invalidate];
    hopeChatRingTimer = nil;
    HopeChatStopRingtonePlayer();
    // CallKit is not used in China (see AppDelegate).
    BOOL callKit = [[NSUserDefaults standardUserDefaults] boolForKey:@"hc_callkit_allowed"];
    if (hopeChatCallObserver == nil && callKit) {
      hopeChatCallObserver = [[CXCallObserver alloc] init];
    }
    // With CallKit, its ring is usually a moment away: wait one round, so the bell does not cut into it.
    if (!callKit) HopeChatStartRingtonePlayer();
    AudioServicesPlaySystemSound(kSystemSoundID_Vibrate);
    hopeChatRingTimer = [NSTimer scheduledTimerWithTimeInterval:2.2
                                                          repeats:YES
                                                            block:^(__unused NSTimer *timer) {
                                                              // The VoIP push can land after the socket invite.
                                                              if (HopeChatCallKitIsRinging()) {
                                                                HopeChatStopRingtonePlayer();
                                                              } else {
                                                                HopeChatStartRingtonePlayer();
                                                              }
                                                              AudioServicesPlaySystemSound(kSystemSoundID_Vibrate);
                                                            }];
    [[NSRunLoop mainRunLoop] addTimer:hopeChatRingTimer forMode:NSRunLoopCommonModes];
  });
}

RCT_EXPORT_METHOD(stopIncomingRingtone)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [hopeChatRingTimer invalidate];
    hopeChatRingTimer = nil;
    HopeChatStopRingtonePlayer();
    [hopeChatOutgoingRingbackTimer invalidate];
    hopeChatOutgoingRingbackTimer = nil;
    HopeChatStopRingbackPlayer();
  });
}

RCT_EXPORT_METHOD(startOutgoingRingback)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [hopeChatRingTimer invalidate];
    hopeChatRingTimer = nil;
    HopeChatStopRingtonePlayer();
    [hopeChatOutgoingRingbackTimer invalidate];
    hopeChatOutgoingRingbackTimer = nil;
    HopeChatStopRingbackPlayer();
    // Plays on whatever session the call has set up, so it follows the call route.
    hopeChatRingbackPlayer = HopeChatLoopPlayer(@"hc_ringback", 0.6f);
    [hopeChatRingbackPlayer play];
    // The session is reconfigured while the call connects, which can pause us.
    hopeChatOutgoingRingbackTimer =
        [NSTimer scheduledTimerWithTimeInterval:1.0
                                        repeats:YES
                                          block:^(__unused NSTimer *timer) {
                                            if (!hopeChatRingbackPlayer.isPlaying) {
                                              [hopeChatRingbackPlayer play];
                                            }
                                          }];
    [[NSRunLoop mainRunLoop] addTimer:hopeChatOutgoingRingbackTimer forMode:NSRunLoopCommonModes];
  });
}

RCT_EXPORT_METHOD(stopOutgoingRingback)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [hopeChatOutgoingRingbackTimer invalidate];
    hopeChatOutgoingRingbackTimer = nil;
    HopeChatStopRingbackPlayer();
  });
}

/* Short in-app sounds. System sounds obey the silent switch. */
RCT_EXPORT_METHOD(playUiSound:(NSString *)name)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    static NSMutableDictionary<NSString *, NSNumber *> *ids = nil;
    if (ids == nil) ids = [NSMutableDictionary new];
    NSNumber *cached = ids[name];
    if (cached == nil) {
      NSURL *url = [[NSBundle mainBundle] URLForResource:[@"hc_" stringByAppendingString:name]
                                           withExtension:@"caf"];
      SystemSoundID soundId = 0;
      if (url == nil ||
          AudioServicesCreateSystemSoundID((__bridge CFURLRef)url, &soundId) != kAudioServicesNoError) {
        return;
      }
      cached = @(soundId);
      ids[name] = cached;
    }
    AudioServicesPlaySystemSound(cached.unsignedIntValue);
  });
}

@end
