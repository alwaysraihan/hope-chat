#import <CoreLocation/CoreLocation.h>

#import <React/RCTBridgeModule.h>

/** Reverse geocoding with Apple's CLGeocoder, so a position is never sent to a third-party map service. */
@interface HopeChatGeocoder : NSObject <RCTBridgeModule>
@end

@implementation HopeChatGeocoder

RCT_EXPORT_MODULE(HopeChatGeocoder);

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

RCT_EXPORT_METHOD(reverseGeocode
                  : (double)lat lng
                  : (double)lng resolve
                  : (RCTPromiseResolveBlock)resolve reject
                  : (RCTPromiseRejectBlock)reject)
{
  // One geocoder per request: a single instance cancels its earlier request when asked again.
  CLGeocoder *geocoder = [[CLGeocoder alloc] init];
  CLLocation *location = [[CLLocation alloc] initWithLatitude:lat longitude:lng];
  [geocoder reverseGeocodeLocation:location
                 completionHandler:^(NSArray<CLPlacemark *> *placemarks, NSError *error) {
                   (void)geocoder; // keeps the geocoder alive until it answers
                   CLPlacemark *p = placemarks.firstObject;
                   if (p == nil) {
                     if (error != nil) {
                       reject(@"geocode_failed", error.localizedDescription, error);
                     } else {
                       resolve([NSNull null]);
                     }
                     return;
                   }
                   NSMutableDictionary *out = [NSMutableDictionary dictionary];
                   out[@"name"] = p.name;
                   out[@"thoroughfare"] = p.thoroughfare;
                   out[@"subThoroughfare"] = p.subThoroughfare;
                   out[@"subLocality"] = p.subLocality;
                   out[@"locality"] = p.locality;
                   out[@"subAdministrativeArea"] = p.subAdministrativeArea;
                   out[@"administrativeArea"] = p.administrativeArea;
                   out[@"country"] = p.country;
                   resolve(out);
                 }];
}

@end
