import React from 'react';
import { View } from 'react-native';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MediaTabNavigatorParamList } from '../types/navigators';
import MediaFilesLinksScreen from '../screens/MediaFilesLinksScreen';
import FilesScreen from '../screens/FilesScreen';
import LinksScreen from '../screens/LinksScreen';
import { Chip, NavHeader } from '../ui';
import { useColors } from '../hooks/useColors';

const Tab = createBottomTabNavigator<MediaTabNavigatorParamList>();

const LABELS: Record<string, string> = { Media: 'Media', Files: 'Files', Links: 'Links' };

const MediaTabNavigator = () => {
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
      <NavHeader title="Photos, files and links" onBack={() => navigation.getParent()?.goBack()} />
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 10 }}>
        {state.routes.map((r, i) => (
          <Chip key={r.key} label={LABELS[r.name] ?? r.name} active={state.index === i} onPress={() => navigation.navigate(r.name)} />
        ))}
      </View>
    </View>
  );
};

export default MediaTabNavigator;
