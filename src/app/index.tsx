import { Redirect } from 'expo-router';

// `/` 에는 화면이 없다: 채팅 탭으로 보낸다(로그아웃 상태면 가드가 로그인으로 보낸다)
export default function Index() {
  return <Redirect href="/chats" />;
}
