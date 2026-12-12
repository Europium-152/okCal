import { Alert } from 'react-native';
import { Camera } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

/** Ask for camera access before opening the in-app camera, explaining a refusal. */
export async function requestCameraAccess(): Promise<boolean> {
  const { granted } = await Camera.requestCameraPermissionsAsync();
  if (!granted) {
    Alert.alert('Permission Required', 'Camera access is needed to take photos of your food.');
  }
  return granted;
}

/**
 * Open the system photo picker. It needs no library permission: the app only ever
 * receives the photo the user picks.
 * Resolves to the photo's local URI, or null if the user cancelled.
 */
export async function pickFromLibrary(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.8,
  });

  return result.canceled ? null : result.assets[0]?.uri ?? null;
}
