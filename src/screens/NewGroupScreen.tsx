import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, FlatList, ActivityIndicator } from 'react-native';
import { StepBar } from '../components/privacy/parts';
import { Check, X } from 'lucide-react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import { RootStackNavigatorParamList } from '../types/navigators';
import { useFriendContacts } from '../hooks/useFriendContacts';
import { Avatar, NavHeader, SearchField, SectionLabel, Button } from '../ui';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'NewGroup'>;

/** Step 1 of 2: pick people. Picked people sit as removable chips at the top. */
export const NewGroupScreen: React.FC<Props> = ({ navigation }) => {
  const c = useColors();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const { friends, shown, loading, failed, hasMore, loadMore, retry } = useFriendContacts({ search });

  const toggleContact = (userId: string) => {
    setSelectedIds(prev => (prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]));
  };

  const selectedContacts = friends.filter(x => selectedIds.includes(x.userId));

  const handleNext = () => {
    if (selectedIds.length === 0) return;
    navigation.navigate('GroupSetup', {
      selectedUserIds: selectedIds,
      selectedNames: selectedContacts.map(x => x.name),
    });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      <NavHeader
        title="New Group"
        background={c.cardBg}
        onBack={() => navigation.goBack()}
        right={
          <Pressable onPress={handleNext} disabled={selectedIds.length === 0} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: selectedIds.length ? c.primary : c.textTertiary, fontWeight: '700', fontSize: 16, paddingHorizontal: 8 }}>
              Next
            </Text>
          </Pressable>
        }
      />
      <StepBar step={1} total={2} label="Choose people" />
      {selectedContacts.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 12 }}>
          {selectedContacts.map(x => (
            <Pressable key={x.userId} onPress={() => toggleContact(x.userId)} style={{ width: 58, alignItems: 'center' }} accessibilityLabel={`Remove ${x.name}`}>
              <Avatar uri={x.avatarUrl} name={x.name} size={54} />
              <View style={{ position: 'absolute', top: -2, right: 0, width: 20, height: 20, borderRadius: 10, backgroundColor: c.textSecondary, alignItems: 'center', justifyContent: 'center' }}>
                <X size={12} color={c.cardBg} strokeWidth={3} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11.5, marginTop: 4, color: c.textPrimary }}>{x.name.split(' ')[0]}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <SearchField placeholder="Search friends" value={search} onChangeText={setSearch} />

      <FlatList
        data={shown}
        extraData={selectedIds}
        keyExtractor={x => x.userId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        ListHeaderComponent={
          <>
            <Text style={{ color: c.textSecondary, fontSize: 13, lineHeight: 19, paddingHorizontal: 16, paddingVertical: 8 }}>
              Only friends can be added here. Others can join with the invite link.
            </Text>
            {shown.length > 0 ? <SectionLabel>People</SectionLabel> : null}
          </>
        }
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={c.primary} style={{ marginTop: shown.length ? 16 : 40 }} />
          ) : failed ? (
            <Text accessibilityRole="button" onPress={() => void retry()} style={{ color: c.textSecondary, textAlign: 'center', marginTop: shown.length ? 16 : 40, fontSize: 14 }}>
              Couldn't load your friends. Tap to try again.
            </Text>
          ) : shown.length === 0 && !hasMore ? (
            <Text style={{ color: c.textSecondary, textAlign: 'center', marginTop: 40, lineHeight: 22, fontSize: 14 }}>
              {search ? 'No friends match your search' : 'No friends yet.'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => {
          const on = selectedIds.includes(item.userId);
          return (
            <Pressable onPress={() => toggleContact(item.userId)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Avatar uri={item.avatarUrl} name={item.name} size={44} />
              <Text style={{ flex: 1, color: c.textPrimary, fontSize: 15.5, fontWeight: '600' }} numberOfLines={1}>{item.name}</Text>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: on ? 0 : 2, borderColor: c.hairline, backgroundColor: on ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </View>
            </Pressable>
          );
        }}
      />
      {selectedIds.length > 0 && (
        <View style={{ padding: 16 }}>
          <Button title={`Next · ${selectedIds.length} selected`} onPress={handleNext} />
        </View>
      )}
    </View>
  );
};

export default NewGroupScreen;
