import React from 'react';
import { Text, View } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { IconButton, type } from '../ui';

/**
 * Props API unchanged. Matches NavHeader's look (chevron, centred headline title,
 * blends into the page) but adds no top safe-area padding: every caller already wraps it in a
 * SafeAreaView.
 */
const BackHeader = ({ title, navigation }: { title: string; navigation: any }) => {
  const c = useColors();
  return (
    <View style={{ backgroundColor: 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 6 }}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 64, right: 64, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={[type.headline, { color: c.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <IconButton
          onPress={() => navigation.goBack()}
          icon={<ChevronLeft size={26} color={c.textPrimary} />}
          label="Back"
        />
      </View>
    </View>
  );
};

export default BackHeader;
