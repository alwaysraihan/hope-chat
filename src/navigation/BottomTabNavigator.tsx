import React from 'react';
import HomeScreen from '../screens/HomeScreen';
import MenuScreen from '../screens/MenuScreen';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import CustomTabBar from '../components/CustomTabBar';
import { BottomTabNavigatorParamList } from '../types/navigators';
import StoryScreen from '../screens/StoryScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import ChirkutScreen from '../screens/ChirkutScreen';

/** চিরকুট as a tab: same screen, no back arrow. */
const ChirkutTab = (props: any) => <ChirkutScreen {...props} asTab />;

const TabNavigator = createBottomTabNavigator<BottomTabNavigatorParamList>();
const BottomTabNavigator = () => {
  return (
    <TabNavigator.Navigator
      tabBar={props => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <TabNavigator.Screen name="Home" component={HomeScreen} />
      <TabNavigator.Screen name="ChirkutTab" component={ChirkutTab} />
      <TabNavigator.Screen name="Story" component={StoryScreen} />
      <TabNavigator.Screen
        name="Notifications"
        component={NotificationsScreen}
      />
      <TabNavigator.Screen name="Menu" component={MenuScreen} />
    </TabNavigator.Navigator>
  );
};

export default BottomTabNavigator;
