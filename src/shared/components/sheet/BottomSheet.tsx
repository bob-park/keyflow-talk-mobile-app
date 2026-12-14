import { useEffect, useState } from 'react';

import { Modal, Pressable, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import useWindowInsets from '@/shared/hooks/useWindowInsets';

import { useTranslation } from 'react-i18next';

const SCRIM_IN_MS = 200;
const SHEET_IN_MS = 250;
const SCRIM_OUT_MS = 150;
const SHEET_OUT_MS = 200;
// 첫 layout 전에도 시트가 화면 밖에 있도록
const OFFSCREEN_PX = 1000;

interface BottomSheetProps {
  visible: boolean;
  /** 배경을 누르거나 뒤로 가기: 부모가 `visible` 을 끈다 */
  onClose: () => void;
  /** 닫히는 애니메이션이 끝났을 때 */
  onHidden?: () => void;
  /** Modal 의 `onDismiss`(iOS): 네이티브 모달이 완전히 사라진 뒤 */
  onDismiss?: () => void;
  accessibilityLabel: string;
  children: React.ReactNode;
}

/**
 * 아래에서 올라오는 메뉴 시트. scrim(--color-overlay)은 제자리에서 흐려지고 시트만 밀려 올라오며, 닫을 땐 조금 더 빨리
 * 거꾸로 간다. 모션 줄이기에선 둘 다 흐려지기만 한다.
 */
export default function BottomSheet({
  visible,
  onClose,
  onHidden,
  onDismiss,
  accessibilityLabel,
  children,
}: Readonly<BottomSheetProps>) {
  // state
  const [mounted, setMounted] = useState<boolean>(visible);

  // hooks
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  // 모달은 창 전체를 덮는다: 넓은 화면 카드 안에서 열어도 창의 실제 안전 영역을 피한다
  const insets = useWindowInsets();
  const scrim = useSharedValue(0);
  const sheet = useSharedValue(0);
  const height = useSharedValue(0);

  // useEffect
  useEffect(() => {
    // 흐려지기는 모션 줄이기에서도 돈다: 기본값(System)이면 바로 끝나 버린다
    const timing = (duration: number, easing: (v: number) => number) => ({
      duration,
      easing,
      reduceMotion: ReduceMotion.Never,
    });
    if (visible) {
      setMounted(true);
      scrim.value = withTiming(1, timing(SCRIM_IN_MS, Easing.out(Easing.quad)));
      sheet.value = withTiming(1, timing(reduceMotion ? SCRIM_IN_MS : SHEET_IN_MS, Easing.out(Easing.cubic)));
      return;
    }
    if (!mounted) return;
    const hide = () => {
      setMounted(false);
      onHidden?.();
    };
    scrim.value = withTiming(0, timing(SCRIM_OUT_MS, Easing.in(Easing.quad)));
    sheet.value = withTiming(0, timing(SHEET_OUT_MS, Easing.in(Easing.cubic)), (finished) => {
      if (finished) scheduleOnRN(hide);
    });
  }, [visible]);

  // handle
  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    height.value = nativeEvent.layout.height;
  };

  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const sheetStyle = useAnimatedStyle(() =>
    reduceMotion
      ? { opacity: sheet.value }
      : { transform: [{ translateY: (1 - sheet.value) * (height.value || OFFSCREEN_PX) }] },
  );

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} onDismiss={onDismiss}>
      <View className="flex-1">
        <Animated.View
          className="bg-overlay dark:bg-overlay-dark absolute inset-0"
          style={scrimStyle}
          pointerEvents="none"
        />
        <Pressable
          className="flex-1"
          accessibilityRole="button"
          accessibilityLabel={t('chat.cancel')}
          onPress={onClose}
        />
        <Animated.View
          className="bg-surface dark:bg-surface-dark rounded-t-container pt-2"
          style={[{ paddingBottom: Math.max(insets.bottom, 12) }, sheetStyle]}
          accessibilityRole="menu"
          accessibilityLabel={accessibilityLabel}
          onLayout={handleLayout}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}
