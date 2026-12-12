import { useRef, useState } from 'react';

import { Alert, Modal, Platform, Pressable, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

import type { LocalFile } from '@/domain/chat/apis/chat.dto';
import Icon from '@/shared/components/icons/Icon';
import type { IconName } from '@/shared/components/icons/Icon';
import useIconColors from '@/shared/hooks/useIconColors';
import { MAX_FILE_COUNT, baseName, isTooLarge } from '@/utils/attachments';

import { useTranslation } from 'react-i18next';

type Source = 'library' | 'camera' | 'files';

/** Extension of a path or name, with its dot; '' without one. */
const extOf = (name: string) => (name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.')) : '');

/**
 * A picked photo or video as a file to upload. iOS hands over a compatible copy (a HEIC photo becomes a JPEG): the
 * name keeps the original's stem with the copy's extension, so other clients see what the bytes are.
 */
function fromAsset(a: ImagePicker.ImagePickerAsset): LocalFile {
  const copyName = baseName(a.uri);
  const name = a.fileName
    ? a.fileName.slice(0, a.fileName.length - extOf(a.fileName).length) + extOf(copyName)
    : copyName;
  return {
    uri: a.uri,
    name,
    size: a.fileSize ?? new File(a.uri).size,
    mimeType: a.mimeType ?? 'application/octet-stream',
  };
}

async function pick(source: Source): Promise<LocalFile[] | undefined> {
  if (source === 'files') {
    const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (res.canceled) return undefined;
    return res.assets.map((a) => ({
      uri: a.uri,
      name: a.name,
      size: a.size ?? new File(a.uri).size,
      mimeType: a.mimeType ?? 'application/octet-stream',
    }));
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images', 'videos'],
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const res =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({ ...options, mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({
          ...options,
          allowsMultipleSelection: true,
          selectionLimit: MAX_FILE_COUNT,
          orderedSelection: true,
        });
  return res.canceled ? undefined : res.assets.map(fromAsset);
}

/** The composer's attach button: a sheet to pick from the photo library, the camera or files. */
export default function AttachmentPicker({ onPick }: Readonly<{ onPick: (files: LocalFile[]) => void }>) {
  // ref
  // iOS can't present the picker while the sheet is still sliding away: it opens once the sheet is gone.
  const chosenRef = useRef<Source | undefined>(undefined);

  // state
  const [open, setOpen] = useState<boolean>(false);

  // hooks
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const colors = useIconColors();
  const insets = useSafeAreaInsets();

  // handle
  const handlePick = async (source: Source) => {
    if (source === 'camera') {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        Alert.alert(t('chat.cameraDenied'));
        return;
      }
    }
    let files: LocalFile[] | undefined;
    try {
      files = await pick(source);
    } catch {
      // No camera (the simulator) or the picker failed to open.
      Alert.alert(t('chat.pickFailed'));
      return;
    }
    if (!files || files.length === 0) return;
    if (files.length > MAX_FILE_COUNT) {
      Alert.alert(t('chat.tooManyFiles', { max: MAX_FILE_COUNT }));
      files = files.slice(0, MAX_FILE_COUNT);
    }
    const tooLarge = files.filter((f) => isTooLarge(f.size));
    if (tooLarge.length > 0) Alert.alert(t('chat.tooLarge', { names: tooLarge.map((f) => f.name).join(', ') }));
    const ok = files.filter((f) => !isTooLarge(f.size));
    if (ok.length > 0) onPick(ok);
  };

  const item = (icon: IconName, label: string, source: Source) => (
    <Pressable
      className="min-h-[52px] flex-row items-center gap-3 px-5 active:opacity-60"
      accessibilityRole="menuitem"
      onPress={() => {
        setOpen(false);
        if (Platform.OS === 'ios') chosenRef.current = source;
        else handlePick(source).catch(() => undefined);
      }}
    >
      <Icon name={icon} size={20} color={colors.content} />
      <Text className="text-content dark:text-content-dark text-base">{label}</Text>
    </Pressable>
  );

  return (
    <>
      <Pressable
        className="size-10 items-center justify-center rounded-xl active:opacity-60"
        hitSlop={2}
        accessibilityRole="button"
        accessibilityLabel={t('chat.attach')}
        onPress={() => setOpen(true)}
      >
        <Icon name="paperclip" size={18} color={colors.muted} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={() => setOpen(false)}
        onDismiss={() => {
          const source = chosenRef.current;
          chosenRef.current = undefined;
          if (source) handlePick(source).catch(() => undefined);
        }}
      >
        <Pressable
          className="flex-1 bg-black/30"
          accessibilityRole="button"
          accessibilityLabel={t('chat.cancel')}
          onPress={() => setOpen(false)}
        />
        <View
          className="bg-surface dark:bg-surface-dark rounded-t-container pt-2"
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          accessibilityRole="menu"
          accessibilityLabel={t('chat.attach')}
        >
          <Text className="text-muted dark:text-muted-dark px-5 py-3 text-sm font-semibold">{t('chat.attach')}</Text>
          {item('image', t('chat.photoLibrary'), 'library')}
          {item('camera', t('chat.camera'), 'camera')}
          {item('file', t('chat.files'), 'files')}
        </View>
      </Modal>
    </>
  );
}
