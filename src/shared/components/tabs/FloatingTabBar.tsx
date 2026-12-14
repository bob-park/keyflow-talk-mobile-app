import { useEffect, useRef } from 'react';

import { PanResponder, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { getFocusedRouteNameFromRoute } from 'expo-router/react-navigation';

import useIconColors from '@/shared/hooks/useIconColors';
import useWideLayout from '@/shared/hooks/useWideLayout';
import { BASE } from '@/utils/fontScale';

import cx from 'classnames';
import { VariableContextProvider, useColorScheme } from 'nativewind';
import { useTranslation } from 'react-i18next';

const MAX_ITEM_WIDTH = 112;
// 탭 바 양옆에 남기는 화면 여백
const SCREEN_MARGIN = 16;
const ITEM_HEIGHT = 56;
const GAP = 4;
const PADDING = 6;
export const TAB_BAR_HEIGHT = ITEM_HEIGHT + PADDING * 2;
// 홈 표시줄이 없는 기기에서 화면 아래와 띄우는 간격
export const TAB_BAR_BOTTOM_MIN = 16;
// 선택 표시가 탭 바 밖으로 나가지 않게 한다: 목표 지점을 지나쳐 튀지 않고(overshootClamping),
// 늘어날 때는 바 가장자리 쪽이 막히면 안쪽으로만 늘어난다
const SLIDE_SPRING = { damping: 18, stiffness: 220, mass: 0.9, overshootClamping: true };
const MAX_STRETCH = 1.18;
// 선택 표시와 바 가장자리 사이에 항상 남기는 틈
const EDGE_MARGIN = 2;

/**
 * 모든 플랫폼(iPhone·iPad·Android)이 쓰는 아래에 떠 있는 탭 바. iPadOS 18+ 의 네이티브 탭(UITabBarController)은 넓은 화면에서 항상 위에 뜨고
 * expo-router NativeTabs 에는 아래로 내리는 옵션이 없어서 직접 그린다.
 */
export default function FloatingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: Readonly<BottomTabBarProps>) {
  // hooks
  const { colorScheme } = useColorScheme();
  const { width } = useWindowDimensions();
  const { t } = useTranslation();
  const wide = useWideLayout();
  const colors = useIconColors();

  // 탭이 많아도 화면 밖으로 나가지 않게, 좁은 화면에서는 탭 너비를 줄인다
  const count = state.routes.length;
  const itemWidth = Math.min(
    MAX_ITEM_WIDTH,
    Math.floor((width - SCREEN_MARGIN * 2 - PADDING * 2 - GAP * (count - 1)) / count),
  );

  const isDark = colorScheme === 'dark';
  const glass = isLiquidGlassAvailable();

  // 선택 표시(물방울): 누른 탭으로 스프링처럼 미끄러지고, 움직이는 동안 가로로 살짝 늘어났다 돌아온다
  const offset = useSharedValue(state.index * (itemWidth + GAP));
  const stretch = useSharedValue(1);
  const draggedRef = useRef<boolean>(false);

  useEffect(() => {
    offset.value = withSpring(state.index * (itemWidth + GAP), SLIDE_SPRING);

    // 끌어서 옮긴 경우에는 모양을 바꾸지 않는다. 눌러서 옮길 때만 살짝 늘어났다 돌아온다
    if (draggedRef.current) {
      draggedRef.current = false;
      return;
    }

    stretch.value = withSequence(
      withTiming(MAX_STRETCH, { duration: 140 }),
      withSpring(1, { damping: 12, stiffness: 200, overshootClamping: true }),
    );
  }, [state.index, itemWidth]);

  // 탭 바 위에서 가로로 끌면 선택 표시가 손가락을 따라오고, 놓은 자리에서 가장 가까운 탭이 선택된다
  const barRef = useRef<React.ComponentRef<typeof View>>(null);
  const barXRef = useRef<number>(0);
  const step = itemWidth + GAP;
  const maxOffset = (state.routes.length - 1) * step;

  const handleSelect = (index: number) => {
    const route = state.routes[index];
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });

    if (state.index !== index && !event.defaultPrevented) {
      navigateToTab(route.key);
    }
  };

  const offsetAt = (pageX: number) =>
    Math.min(Math.max(pageX - barXRef.current - PADDING - itemWidth / 2, 0), maxOffset);

  const handleDragEnd = (pageX: number) => {
    const index = Math.round(offsetAt(pageX) / step);

    draggedRef.current = index !== state.index;
    offset.value = withSpring(index * step, SLIDE_SPRING);
    handleSelect(index);
  };

  const panResponder = PanResponder.create({
    // 살짝 누르는 것은 탭 버튼이 받도록, 가로로 움직이기 시작했을 때만 끌기로 본다
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderGrant: (_, gesture) => {
      barRef.current?.measureInWindow((x: number) => {
        barXRef.current = x;
        offset.value = offsetAt(gesture.moveX || gesture.x0);
      });
    },
    onPanResponderMove: (_, gesture) => {
      offset.value = offsetAt(gesture.moveX);
    },
    onPanResponderRelease: (_, gesture) => handleDragEnd(gesture.moveX),
    // 시스템이 끌기를 가져가면(취소) 탭을 바꾸지 않고 제자리로 돌린다
    onPanResponderTerminate: () => {
      offset.value = withSpring(state.index * step, SLIDE_SPRING);
    },
  });

  const indicatorStyle = useAnimatedStyle(() => {
    // 가운데를 기준으로 늘어나면 양 끝 탭에서는 바 밖으로 나간다. 넘치는 만큼 안쪽으로 밀어 준다
    const extra = (itemWidth * (stretch.value - 1)) / 2;
    const room = PADDING - EDGE_MARGIN;
    const pushRight = Math.max(0, extra - room - offset.value);
    const pushLeft = Math.max(0, offset.value + extra - room - maxOffset);

    return {
      transform: [
        { translateX: offset.value + pushRight - pushLeft },
        { scaleX: stretch.value },
        { scaleY: 2 - stretch.value },
      ],
    };
  });

  // 탭 안 stack 의 첫 화면에서만 보인다: 대화방·새 방·초대·멤버·이미지 보기에서는 숨긴다
  const nested = getFocusedRouteNameFromRoute(state.routes[state.index]);
  if (nested !== undefined && nested !== 'index') return null;
  // 넓은 화면은 사이드바가 탭을 대신한다
  if (wide) return null;

  // 탭 이름은 글자 크기가 고정이다: 앱 설정은 기준 크기로 되돌리고, OS 글자 크기는 label 의 allowFontScaling={false} 로 막는다
  return (
    <VariableContextProvider value={BASE}>
      <View
        className="absolute inset-x-0 items-center"
        style={{ bottom: Math.max(insets.bottom, TAB_BAR_BOTTOM_MIN) }}
        pointerEvents="box-none"
      >
        <View
          ref={barRef}
          accessibilityRole="tablist"
          // 끌기 첫 순간부터 맞는 위치를 쓰도록 미리 재 둔다(화면 회전·크기 변경 때도 다시 잰다)
          onLayout={() => barRef.current?.measureInWindow((x: number) => (barXRef.current = x))}
          {...panResponder.panHandlers}
        >
          <GlassView
            glassEffectStyle="regular"
            colorScheme={isDark ? 'dark' : 'light'}
            isInteractive
            style={[
              // overflow: 'hidden' 을 주지 않는다: 누를 때 유리 전체가 살짝 커지는 Liquid Glass 반응(isInteractive)이 잘려 사라진다
              { flexDirection: 'row', gap: 4, padding: 6, borderRadius: 999 },
              // Liquid Glass 는 iOS 26+ 만 된다. Android 와 이전 iOS 는 같은 모양의 반투명 면으로 대신한다.
              !glass && {
                backgroundColor: isDark ? '#262626f2' : '#fffffff2',
                borderWidth: 1,
                borderColor: isDark ? '#525252' : '#ffffff',
                boxShadow: '0 6px 24px rgba(0, 0, 0, 0.12)',
              },
            ]}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: 'absolute',
                  left: PADDING,
                  top: PADDING,
                  // 높이 대신 위아래 고정: 큰 글자로 탭이 커져도 표시가 탭을 덮는다
                  bottom: PADDING,
                  width: itemWidth,
                  borderRadius: ITEM_HEIGHT / 2,
                  backgroundColor: isDark ? '#ffffff1f' : '#0000000f',
                },
                indicatorStyle,
              ]}
            />
            {state.routes.map((route, index) => {
              const { options } = descriptors[route.key];
              const focused = state.index === index;
              const color = focused ? colors.accent : colors.muted;
              const badge = options.tabBarBadge === undefined ? null : String(options.tabBarBadge);

              return (
                <TouchableOpacity
                  key={route.key}
                  className="items-center justify-center gap-0.5 rounded-full"
                  style={{ width: itemWidth, minHeight: ITEM_HEIGHT }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={badge ? `${options.title}, ${t('chat.unread', { n: badge })}` : options.title}
                  onPress={() => handleSelect(index)}
                >
                  <View>
                    {options.tabBarIcon?.({ focused, color, size: 24 })}
                    {badge && (
                      // 아이콘 오른쪽 위에 걸친다. 둘레는 탭 바 바탕색으로 둘러 아이콘과 떨어져 보이게 한다
                      <View
                        className="bg-error dark:bg-error-dark absolute h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px]"
                        style={{ top: -6, left: 14, borderWidth: 2, borderColor: isDark ? '#262626' : '#ffffff' }}
                      >
                        <Text
                          className="text-on-error dark:text-on-error-dark text-[11px] font-bold"
                          numberOfLines={1}
                          allowFontScaling={false}
                        >
                          {badge}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    className={cx('text-xs', focused ? 'font-semibold' : 'font-medium')}
                    style={{ color }}
                    numberOfLines={1}
                    allowFontScaling={false}
                  >
                    {options.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </GlassView>
        </View>
      </View>
    </VariableContextProvider>
  );
}
