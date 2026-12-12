import { View } from 'react-native';

// shortcut: placeholder so typed routes resolve `/chats/[roomId]`; the room screen replaces it in a later task.
export default function ChatRoom() {
  return <View className="bg-surface dark:bg-surface-dark flex-1" />;
}
