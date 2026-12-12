import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, Alert, BackHandler, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, FlashMode } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';

interface FoodCameraProps {
  onCapture: (uri: string) => void;
  onClose: () => void;
}

const NEXT_FLASH: Record<string, FlashMode> = { auto: 'on', on: 'off', off: 'auto' };
const PHOTO_ASPECT = 3 / 4; // portrait 4:3, so the preview matches what gets captured

/**
 * In-app camera for AI Photo. The system camera always asks "Use Photo / Retake" after the
 * shutter; here the shutter goes straight to the review screen, which has its own Retake.
 */
export default function FoodCamera({ onCapture, onClose }: FoodCameraProps) {
  const cameraRef = useRef<CameraView>(null);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('auto');
  const [area, setArea] = useState({ width: 0, height: 0 });

  // Android's back button closes the camera, not the whole screen
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const takePhoto = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.8 });
      if (photo) onCapture(photo.uri);
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Camera error', 'Could not take the photo. Please try again.');
    } finally {
      busy.current = false;
    }
  };

  const previewWidth = Math.min(area.width, area.height * PHOTO_ASPECT);

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close camera"
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.iconButton, styles.flashButton]}
          onPress={() => setFlash(NEXT_FLASH[flash])}
          accessibilityRole="button"
          accessibilityLabel={`Flash ${flash}`}
        >
          <Ionicons name={flash === 'off' ? 'flash-off' : 'flash'} size={22} color="#fff" />
          <Text style={styles.flashText}>{flash}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.previewArea} onLayout={(e) => setArea(e.nativeEvent.layout)}>
        <CameraView
          ref={cameraRef}
          testID="food-camera"
          style={{ width: previewWidth, height: previewWidth / PHOTO_ASPECT }}
          facing="back"
          flash={flash}
          onCameraReady={() => setReady(true)}
          onMountError={(e) => Alert.alert('Camera error', e.message)}
        />
      </View>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.shutter, !ready && styles.shutterDisabled]}
          onPress={takePhoto}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel="Take photo"
        >
          <View style={styles.shutterInner} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  iconButton: {
    minWidth: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flashButton: {
    flexDirection: 'row',
    gap: 4,
  },
  flashText: {
    color: '#fff',
    fontSize: 14,
    textTransform: 'capitalize',
  },
  previewArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterDisabled: {
    opacity: 0.4,
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
});
