jest.mock('react-native-fs', () => ({ CachesDirectoryPath: '/cache' }));
jest.mock('react-native-share', () => ({ open: jest.fn() }));
jest.mock('../src/services/chatService', () => ({ fetchHopenityChatMessages: jest.fn() }));

import { fetchHopenityChatMessages } from '../src/services/chatService';
import { chatFileFromMessage, fetchChatFiles, fileKind, safeFileName } from '../src/services/v2/chatFiles';
import { chatFromRoutes } from '../src/services/v2/chatFromRoutes';

const fetchMock = fetchHopenityChatMessages as jest.Mock;
const fileRow = (id: number) => ({ id, type: 'file', meta: { url: `https://cdn.example/${id}.pdf`, name: `${id}.pdf`, size: 10 } });

describe('chat files', () => {
  beforeEach(() => fetchMock.mockReset());

  it('picks a type from the name, then the mime', () => {
    expect(fileKind('a.PDF')).toBe('pdf');
    expect(fileKind('a.xlsx')).toBe('sheet');
    expect(fileKind('noext', 'application/pdf')).toBe('pdf');
    expect(fileKind('noext')).toBe('other');
  });

  it('never lets a name leave the cache folder', () => {
    expect(safeFileName('../../etc/passwd')).toBe('passwd');
    expect(safeFileName('..')).toBe('file');
    expect(safeFileName(`${'x'.repeat(200)}.docx`)).toHaveLength(80);
  });

  it('lists only live file messages with a web address', () => {
    expect(chatFileFromMessage(fileRow(1))).toMatchObject({ id: '1', name: '1.pdf', size: 10 });
    expect(chatFileFromMessage({ ...fileRow(1), deletedAt: 'x' })).toBeNull();
    expect(chatFileFromMessage({ id: 2, type: 'image' })).toBeNull();
    expect(chatFileFromMessage({ id: 3, type: 'file', meta: { url: 'file:///etc/hosts' } })).toBeNull();
  });

  it('walks back through pages until it finds files', async () => {
    fetchMock
      .mockResolvedValueOnce({ messages: [{ id: 90, type: 'text' }], pagination: { hasMore: true, nextBefore: 90 } })
      .mockResolvedValueOnce({ messages: [fileRow(40), fileRow(41)], pagination: { hasMore: true, nextBefore: 40 } });
    const page = await fetchChatFiles('7', 't', true);
    expect(page.files.map(f => f.id)).toEqual(['41', '40']);
    expect(page.nextBefore).toBe(40);
    expect(fetchMock.mock.calls[1][2]).toMatchObject({ before: 90, isGroup: true });
  });

  it('stops when the history ends', async () => {
    fetchMock.mockResolvedValue({ messages: [], pagination: { hasMore: false, nextBefore: null } });
    await expect(fetchChatFiles('7', 't', false)).resolves.toEqual({ files: [], nextBefore: null });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reads the chat from the screen underneath the media tabs', () => {
    expect(chatFromRoutes([{ name: 'ConversationAction', params: { conversationId: '5', isV1Chat: true } }, { name: 'MediaTab' }])).toEqual({ chatId: '5', useV2: false });
    expect(chatFromRoutes([{ name: 'GroupInfo', params: { conversationId: '9' } }])).toEqual({ chatId: '9', useV2: true });
    expect(chatFromRoutes([{ name: 'MediaTab' }])).toBeNull();
  });
});
