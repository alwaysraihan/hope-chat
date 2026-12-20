import React, { useMemo } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Link2 } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Group, Row, EmptyState } from '../ui';
import { getSharedLinks } from '../services/v2/chatInfo';

const LinksScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const links = useMemo(() => getSharedLinks(), []);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {links.length === 0 ? (
        <EmptyState icon={<Link2 size={32} color={c.textTertiary} />} title="No links yet" />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 40 }}>
          <Group>
            {links.map((l, i) => (
              <Row
                key={l.id}
                first={i === 0}
                icon={<Link2 size={18} color="#fff" />}
                iconBg="#0A84FF"
                title={l.title}
                subtitle={l.url}
                value={l.date}
                onPress={() => Linking.openURL(l.url).catch(() => {})}
              />
            ))}
          </Group>
        </ScrollView>
      )}
    </View>
  );
};

export default LinksScreen;
