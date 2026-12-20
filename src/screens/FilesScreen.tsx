import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { FileText } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Group, Row, EmptyState } from '../ui';
import { getSharedFiles } from '../services/v2/chatInfo';

const FilesScreen = (_props: { navigation?: any }) => {
  const c = useColors();
  const files = useMemo(() => getSharedFiles(), []);
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      {files.length === 0 ? (
        <EmptyState icon={<FileText size={32} color={c.textTertiary} />} title="No files yet" />
      ) : (
        <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 40 }}>
          <Group>
            {files.map((f, i) => (
              <Row
                key={f.id}
                first={i === 0}
                icon={<FileText size={18} color="#fff" />}
                iconBg={c.primary}
                title={f.name}
                subtitle={`${f.type} · ${f.sizeLabel}`}
                value={f.date}
              />
            ))}
          </Group>
        </ScrollView>
      )}
    </View>
  );
};

export default FilesScreen;
