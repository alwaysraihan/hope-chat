import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackNavigatorParamList } from '../types/navigators';
import InboxScreen from '../screens/InboxScreen';
import ProfileScreen from '../screens/ProfileScreen';
import BottomTabNavigator from './BottomTabNavigator';
import SearchScreen from '../screens/SearchScreen';
import ConversationActionScreen from '../screens/ConversationActionScreen';
import EditSearchHistoryScreen from '../screens/EditSearchHistoryScreen';
import ArchiveScreen from '../screens/ArchiveScreen';
import AutoSavePhotosScreen from '../screens/AutoSavePhotosScreen';
import NotificationsSoundsScreen from '../screens/NotificationsSoundsScreen';
import PinnedMessagesScreen from '../screens/PinnedMessagesScreen';
import WordEffectsScreen from '../screens/WordEffectsScreen';
import NicknamesScreen from '../screens/NicknamesScreen';
import MediaTabNavigator from './MediaTabNavigator';
import { NewGroupScreen } from '../screens/NewGroupScreen';
import GroupSetupScreen from '../screens/GroupSetupScreen';
import GroupInfoScreen from '../screens/GroupInfoScreen';
import AddGroupMembersScreen from '../screens/AddGroupMembersScreen';
import JoinGroupScreen from '../screens/JoinGroupScreen';
import PremiumCallSetupScreen from '../screens/PremiumCallSetupScreen';
import MyBookingsScreen from '../screens/MyBookingsScreen';
import BookingPersonScreen from '../screens/BookingPersonScreen';
import BookCallScreen from '../screens/BookCallScreen';
import HopeWishScreen from '../screens/HopeWishScreen';
import ChirkutScreen from '../screens/ChirkutScreen';
import ChirkutNoteScreen from '../screens/ChirkutNoteScreen';
import ChithiReplyScreen from '../screens/ChithiReplyScreen';
import ReadReceiptsScreen from '../screens/ReadReceiptsScreen';
import GroupAddsScreen from '../screens/GroupAddsScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScren';
import LoginScreen from '../screens/LoginScreen';
import BlockUserScreen from '../screens/BlockUserScreen';
import AudioCallScreen from '../screens/AudioCallScreen';
import TypingIndicatorScreen from '../screens/TypingIndicatorScreen';
import ThemeScreen from '../screens/ThemeScreen';
import DisappearingMessagesScreen from '../screens/DisappearingMessagesScreen';
import ReportProblemScreen from '../screens/ReportProblemScreen';
import MessagePermissionsScreen from '../screens/MessagePermissionsScreen';
import RestrictUserScreen from '../screens/RestrictUserScreen';
import MessageRequestsScreen from '../screens/MessegeRequestScreen';
import EncryptionSetupScreen from '../screens/EncryptionSetupScreen';
import QrCodeScreen from '../screens/QrCodeScreen';
import SafetyNumberScreen from '../screens/SafetyNumberScreen';
import ReactionsScreen from '../screens/ReactionsScreen';
import VideoCallScreen from '../screens/VideoCallScreen';
import EmailLoginScreen from '../screens/EmailLoginScreen';
import LoginCodeScreen from '../screens/LoginCodeScreen';
import DeviceApprovalWaitScreen from '../screens/DeviceApprovalWaitScreen';
import IncomingCallScreen from '../screens/IncomingCallScreen';
import StoryViewerScreen from '../screens/StoryViewerScreen';
import CreateStoryScreen from '../screens/CreateStoryScreen';
import SettingsScreen from '../screens/SettingsScreen';
import BlockedPeopleScreen from '../screens/BlockedPeopleScreen';
import DevicesScreen from '../screens/DevicesScreen';
import StorageScreen from '../screens/StorageScreen';
import CallHistoryScreen from '../screens/CallHistoryScreen';
import SellerCartViewScreen from '../screens/SellerCartViewScreen';
import SellerOrdersScreen from '../screens/SellerOrdersScreen';
import SellerInboxScreen from '../screens/SellerInboxScreen';
import ShopChatSampleScreen from '../screens/ShopChatSampleScreen';
import ShopAwayHoursScreen from '../screens/ShopAwayHoursScreen';
import ShopOrderTrackingScreen from '../screens/ShopOrderTrackingScreen';
import ShopCheckoutScreen from '../screens/ShopCheckoutScreen';
import ShopCartScreen from '../screens/ShopCartScreen';
import StickerStoreScreen from '../screens/StickerStoreScreen';
import ShopCampaignsScreen from '../screens/ShopCampaignsScreen';
import ClickToChatAdScreen from '../screens/ClickToChatAdScreen';
import AdPreferencesScreen from '../screens/AdPreferencesScreen';
import BusinessOffersScreen from '../screens/BusinessOffersScreen';
import HiddenChatsSettingsScreen from '../screens/HiddenChatsSettingsScreen';
import HiddenChatsScreen from '../screens/HiddenChatsScreen';
import HiddenChatsIntroScreen from '../screens/HiddenChatsIntroScreen';
import ChatLockedChatsScreen from '../screens/ChatLockedChatsScreen';
import ChatLockNotificationsScreen from '../screens/ChatLockNotificationsScreen';
import ChatLockSettingsScreen from '../screens/ChatLockSettingsScreen';
import ChatLockResetScreen from '../screens/ChatLockResetScreen';
import ChatUnlockScreen from '../screens/ChatUnlockScreen';
import ChatLockSetupScreen from '../screens/ChatLockSetupScreen';
import ChatLockIntroScreen from '../screens/ChatLockIntroScreen';
import DataSaverScreen from '../screens/DataSaverScreen';
import QuickRepliesScreen from '../screens/QuickRepliesScreen';
import ChatSearchScreen from '../screens/ChatSearchScreen';
import MentionsScreen from '../screens/MentionsScreen';
import SavedMessagesScreen from '../screens/SavedMessagesScreen';
import ScheduledMessagesScreen from '../screens/ScheduledMessagesScreen';
import GroupLeaveScreen from '../screens/GroupLeaveScreen';
import GroupLogScreen from '../screens/GroupLogScreen';
import GroupRequestsScreen from '../screens/GroupRequestsScreen';
import GroupInviteScreen from '../screens/GroupInviteScreen';
import GroupPermissionsScreen from '../screens/GroupPermissionsScreen';
import GroupAdminRightsScreen from '../screens/GroupAdminRightsScreen';
import GroupMembersScreen from '../screens/GroupMembersScreen';
import GroupManageScreen from '../screens/GroupManageScreen';
// HopeChat 2.0 screens
import OfficialChatScreen from '../screens/OfficialChatScreen';
import OfficialInfoScreen from '../screens/OfficialInfoScreen';
import NewChatScreen from '../screens/NewChatScreen';
import BookingConfirmedScreen from '../screens/BookingConfirmedScreen';
import BookingWaitingRoomScreen from '../screens/BookingWaitingRoomScreen';
import BookingRescheduleScreen from '../screens/BookingRescheduleScreen';
import BookingCancelScreen from '../screens/BookingCancelScreen';
import BookingNoShowScreen from '../screens/BookingNoShowScreen';
import BookingRateScreen from '../screens/BookingRateScreen';
import CreatorDashboardScreen from '../screens/CreatorDashboardScreen';
import BookingRulesScreen from '../screens/BookingRulesScreen';
import BookingRequestScreen from '../screens/BookingRequestScreen';
import { useChatLockSync } from '../components/privacy/useChatLockSync';

const RootStack = createNativeStackNavigator<RootStackNavigatorParamList>();

const StackNavigator = () => {
  useChatLockSync();
  return (
    <RootStack.Navigator
      initialRouteName="BottomTab"
      screenOptions={{ headerShown: false }}
    >
      <RootStack.Screen name="BottomTab" component={BottomTabNavigator} />
      <RootStack.Screen name="Login" component={LoginScreen} />
      <RootStack.Screen name="EmailLogin" component={EmailLoginScreen} />
      <RootStack.Screen
        name="DeviceApprovalWait"
        component={DeviceApprovalWaitScreen}
      />
      <RootStack.Screen name="LoginCode" component={LoginCodeScreen} />
      <RootStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <RootStack.Screen name="MediaTab" component={MediaTabNavigator} />
      <RootStack.Screen name="Inbox" component={InboxScreen} />
      <RootStack.Screen name="Profile" component={ProfileScreen} />
      <RootStack.Screen name="Search" component={SearchScreen} />
      <RootStack.Screen name="QrCode" component={QrCodeScreen} />
      <RootStack.Screen name="Archive" component={ArchiveScreen} />
      <RootStack.Screen
        name="EditSearchHistory"
        component={EditSearchHistoryScreen}
      />
      <RootStack.Screen
        name="AutoSavePhotos"
        component={AutoSavePhotosScreen}
      />
      <RootStack.Screen
        name="NotificationsSounds"
        component={NotificationsSoundsScreen}
      />
      <RootStack.Screen
        name="PinnedMessages"
        component={PinnedMessagesScreen}
      />
      <RootStack.Screen name="WordEffects" component={WordEffectsScreen} />
      <RootStack.Screen name="Nicknames" component={NicknamesScreen} />
      <RootStack.Screen name="NewGroup" component={NewGroupScreen} />
      <RootStack.Screen name="GroupSetup" component={GroupSetupScreen} />
      <RootStack.Screen name="GroupInfo" component={GroupInfoScreen} />
      <RootStack.Screen name="AddGroupMembers" component={AddGroupMembersScreen} />
      <RootStack.Screen name="JoinGroup" component={JoinGroupScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="PremiumCallSetup" component={PremiumCallSetupScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="MyBookings" component={MyBookingsScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="BookingPerson" component={BookingPersonScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="BookCall" component={BookCallScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="HopeWish" component={HopeWishScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="Chirkut" component={ChirkutScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="ChirkutNote" component={ChirkutNoteScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="ChithiReply" component={ChithiReplyScreen} options={{ headerShown: false }} />
      <RootStack.Screen name="ReadReceipts" component={ReadReceiptsScreen} />
      <RootStack.Screen name="GroupAdds" component={GroupAddsScreen} />
      <RootStack.Screen
        name="TypingIndicator"
        component={TypingIndicatorScreen}
      />
      <RootStack.Screen
        name="AudioCall"
        component={AudioCallScreen}
        options={{ gestureEnabled: false }}
      />
      <RootStack.Screen
        name="VideoCall"
        component={VideoCallScreen}
        options={{ gestureEnabled: false }}
      />
      <RootStack.Screen
        name="IncomingCall"
        component={IncomingCallScreen}
        options={{
          presentation: 'fullScreenModal',
          animation: 'fade',
          gestureEnabled: false,
        }}
      />
      <RootStack.Screen
        name="StoryViewer"
        component={StoryViewerScreen}
        // See-through with no animation of its own: the viewer grows out of the tapped story and closes back into it.
        options={{
          presentation: 'transparentModal',
          animation: 'none',
          gestureEnabled: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <RootStack.Screen name="CreateStory" component={CreateStoryScreen} />
      <RootStack.Screen name="Settings" component={SettingsScreen} />
      <RootStack.Screen name="BlockedPeople" component={BlockedPeopleScreen} />
      <RootStack.Screen name="Devices" component={DevicesScreen} />
      <RootStack.Screen name="Storage" component={StorageScreen} />
      <RootStack.Screen name="CallHistory" component={CallHistoryScreen} />
      <RootStack.Screen name="SellerCartView" component={SellerCartViewScreen} />
      <RootStack.Screen name="SellerOrders" component={SellerOrdersScreen} />
      <RootStack.Screen name="ShopChatSample" component={ShopChatSampleScreen} />
      <RootStack.Screen name="ShopAwayHours" component={ShopAwayHoursScreen} />
      <RootStack.Screen name="SellerInbox" component={SellerInboxScreen} />
      <RootStack.Screen name="ShopOrderTracking" component={ShopOrderTrackingScreen} />
      <RootStack.Screen name="ShopCheckout" component={ShopCheckoutScreen} />
      <RootStack.Screen name="ShopCart" component={ShopCartScreen} />
      <RootStack.Screen name="StickerStore" component={StickerStoreScreen} />
      <RootStack.Screen name="ShopCampaigns" component={ShopCampaignsScreen} />
      <RootStack.Screen name="ClickToChatAd" component={ClickToChatAdScreen} />
      <RootStack.Screen name="AdPreferences" component={AdPreferencesScreen} />
      <RootStack.Screen name="BusinessOffers" component={BusinessOffersScreen} />
      <RootStack.Screen name="HiddenChatsSettings" component={HiddenChatsSettingsScreen} />
      <RootStack.Screen name="HiddenChats" component={HiddenChatsScreen} />
      <RootStack.Screen name="HiddenChatsIntro" component={HiddenChatsIntroScreen} />
      <RootStack.Screen name="ChatLockedChats" component={ChatLockedChatsScreen} />
      <RootStack.Screen name="ChatLockNotifications" component={ChatLockNotificationsScreen} />
      <RootStack.Screen name="ChatLockSettings" component={ChatLockSettingsScreen} />
      <RootStack.Screen name="ChatLockReset" component={ChatLockResetScreen} />
      <RootStack.Screen name="ChatUnlock" component={ChatUnlockScreen} />
      <RootStack.Screen name="ChatLockSetup" component={ChatLockSetupScreen} />
      <RootStack.Screen name="ChatLockIntro" component={ChatLockIntroScreen} />
      <RootStack.Screen name="DataSaver" component={DataSaverScreen} />
      <RootStack.Screen name="QuickReplies" component={QuickRepliesScreen} />
      <RootStack.Screen name="ChatSearch" component={ChatSearchScreen} />
      <RootStack.Screen name="Mentions" component={MentionsScreen} />
      <RootStack.Screen name="SavedMessages" component={SavedMessagesScreen} />
      <RootStack.Screen name="ScheduledMessages" component={ScheduledMessagesScreen} />
      <RootStack.Screen name="GroupLeave" component={GroupLeaveScreen} />
      <RootStack.Screen name="GroupLog" component={GroupLogScreen} />
      <RootStack.Screen name="GroupRequests" component={GroupRequestsScreen} />
      <RootStack.Screen name="GroupInvite" component={GroupInviteScreen} />
      <RootStack.Screen name="GroupPermissions" component={GroupPermissionsScreen} />
      <RootStack.Screen name="GroupAdminRights" component={GroupAdminRightsScreen} />
      <RootStack.Screen name="GroupMembers" component={GroupMembersScreen} />
      <RootStack.Screen name="GroupManage" component={GroupManageScreen} />
      {/* HopeChat 2.0 */}
      <RootStack.Screen name="OfficialChat" component={OfficialChatScreen} />
      <RootStack.Screen name="OfficialInfo" component={OfficialInfoScreen} />
      <RootStack.Screen name="NewChat" component={NewChatScreen} />
      <RootStack.Screen name="BookingConfirmed" component={BookingConfirmedScreen} />
      <RootStack.Screen name="BookingWaitingRoom" component={BookingWaitingRoomScreen} />
      <RootStack.Screen name="BookingReschedule" component={BookingRescheduleScreen} />
      <RootStack.Screen name="BookingCancel" component={BookingCancelScreen} />
      <RootStack.Screen name="BookingNoShow" component={BookingNoShowScreen} />
      <RootStack.Screen name="BookingRate" component={BookingRateScreen} />
      <RootStack.Screen name="CreatorDashboard" component={CreatorDashboardScreen} />
      <RootStack.Screen name="BookingRules" component={BookingRulesScreen} />
      <RootStack.Screen name="BookingRequest" component={BookingRequestScreen} />
      <RootStack.Screen
        name="DisappearingMessages"
        component={DisappearingMessagesScreen}
      />
      <RootStack.Screen name="ReportProblem" component={ReportProblemScreen} />
      <RootStack.Screen
        name="MessagePermissions"
        component={MessagePermissionsScreen}
      />
      <RootStack.Screen name="RestrictUser" component={RestrictUserScreen} />
      <RootStack.Screen name="EncryptionSetup" component={EncryptionSetupScreen} />
      <RootStack.Screen name="SafetyNumber" component={SafetyNumberScreen} />
      <RootStack.Screen
        name="MessageRequests"
        component={MessageRequestsScreen}
      />
      <RootStack.Screen
        name="Reactions"
        component={ReactionsScreen}
      />
      <RootStack.Screen
        options={{
          presentation: 'formSheet',
          sheetAllowedDetents: 'fitToContents',
          contentStyle: { backgroundColor: 'transparent' },
        }}
        name="BlockedUser"
        component={BlockUserScreen}
      />
      <RootStack.Screen name="Theme" component={ThemeScreen} />
      <RootStack.Screen
        name="ConversationAction"
        component={ConversationActionScreen}
      />
    </RootStack.Navigator>
  );
};

export default StackNavigator;
