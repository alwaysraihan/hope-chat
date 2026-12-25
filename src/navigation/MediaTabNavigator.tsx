import React, { useState } from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MediaTabNavigatorParamList } from '../types/navigators';
import MediaFilesLinksScreen from '../screens/MediaFilesLinksScreen';
import FilesScreen from '../screens/FilesScreen';
import LinksScreen from '../screens/LinksScreen';
import { chatFromRoutes } from '../services/v2/chatFromRoutes';
import { useLockGate } from '../services/search/useLockGate';
import { Chip, NavHeader } from '../ui';
import { useColors } from '../hooks/useColors';

const Tab = createBottomTabNavigator<MediaTabNavigatorParamList>();

const LABELS: Record<string, string> = { Media: 'Media', Files: 'Files', Links: 'Links' };

const MediaTabNavigator = ({ navigation, route }: { navigation: any; route: { params?: object } }) => {
  const [chat] = useState(() => chatFromRoutes(navigation.getState()?.routes ?? []));
  // Long-pressing a locked chat reaches its info screen: its media still needs the passcode.
  const locked = useLockGate(navigation, chat?.chatId, '', { route: 'MediaTab', params: route.params });
  if (locked) return null;
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarPosition: 'top',
      }}
      tabBar={props => <MediaTopBarImpl {...props} />}
    >
      <Tab.Screen name="Media" component={MediaFilesLinksScreen} />
      <Tab.Screen name="Files" component={FilesScreen} />
      <Tab.Screen name="Links" component={LinksScreen} />
    </Tab.Navigator>
  );
};

const MediaTopBarImpl = ({ state, navigation }: BottomTabBarProps) => {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.background }}>
      <NavHeader title="Photos, Files and Links" onBack={() => navigation.getParent()?.goBack()} />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
        {state.routes.map((r, i) => (
          <Chip key={r.key} label={LABELS[r.name] ?? r.name} active={state.index === i} onPress={() => navigation.navigate(r.name)} />
        ))}
      </View>
    </View>
  );
};

export default MediaTabNavigator;
