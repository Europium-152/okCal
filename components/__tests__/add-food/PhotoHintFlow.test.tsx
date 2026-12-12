import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import AddFood from '@/app/add-food';
import AddIngredient from '@/app/add-ingredient';
import { processFoodImage } from '@/services/aiService';

jest.mock('@/services/aiService', () => ({
  processFoodImage: jest.fn(),
  processFoodDescription: jest.fn(),
}));
jest.mock('@/components/BarcodeScanner', () => 'BarcodeScanner');

const mockTakePicture = jest.fn();
jest.mock('expo-camera', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Camera: { requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })) },
    CameraView: React.forwardRef(function CameraView(props: object, ref: unknown) {
      React.useImperativeHandle(ref, () => ({ takePictureAsync: mockTakePicture }));
      return React.createElement(View, props);
    }),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: require('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const navigation = { goBack: jest.fn() } as any;
const route = { params: {} } as any;

const photoResult = (uri: string) => ({ canceled: false, assets: [{ uri }] }) as any;

async function pressShutter(screen: ReturnType<typeof render>, uri: string) {
  mockTakePicture.mockResolvedValueOnce({ uri });
  fireEvent(await screen.findByTestId('food-camera'), 'cameraReady');
  fireEvent.press(screen.getByLabelText('Take photo'));
  await screen.findByText('Add a hint');
}

async function takePhoto() {
  const screen = render(<AddFood navigation={navigation} route={route} />);
  fireEvent.press(screen.getByText('AI Photo'));
  fireEvent.press(screen.getByText('Take Photo'));
  await pressShutter(screen, 'file://meal.jpg');
  return screen;
}

describe('AI Photo hint flow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('asks for the hint after the photo, and does not analyze until told to', async () => {
    const screen = await takePhoto();

    expect(screen.getByLabelText('Your meal photo').props.source).toEqual({ uri: 'file://meal.jpg' });
    expect(processFoodImage).not.toHaveBeenCalled();
  });

  it('sends the photo and hint for analysis, keeping both after a failure', async () => {
    jest.mocked(processFoodImage).mockRejectedValueOnce(new Error('Nope.'));
    const screen = await takePhoto();

    fireEvent.changeText(screen.getByLabelText('Hint'), ' lasagna ');
    fireEvent.press(screen.getByText('Analyze with AI'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(processFoodImage).toHaveBeenCalledWith('file://meal.jpg', 'lasagna');
    expect(screen.getByLabelText('Hint').props.value).toBe(' lasagna ');
    expect(screen.getByLabelText('Your meal photo')).toBeTruthy();
  });

  it('keeps the photo and hint if the camera is closed during a retake', async () => {
    const screen = await takePhoto();
    fireEvent.changeText(screen.getByLabelText('Hint'), 'soup');

    fireEvent.press(screen.getByText('Retake'));
    fireEvent.press(await screen.findByLabelText('Close camera'));

    expect(screen.getByLabelText('Your meal photo').props.source).toEqual({ uri: 'file://meal.jpg' });
    expect(screen.getByLabelText('Hint').props.value).toBe('soup');
  });

  it('replaces the photo on retake', async () => {
    const screen = await takePhoto();

    fireEvent.press(screen.getByText('Retake'));
    await pressShutter(screen, 'file://again.jpg');

    expect(screen.getByLabelText('Your meal photo').props.source).toEqual({ uri: 'file://again.jpg' });
  });

  it('opens the gallery without asking for library access', async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(photoResult('file://other.jpg'));
    const screen = render(<AddFood navigation={navigation} route={route} />);
    fireEvent.press(screen.getByText('AI Photo'));
    fireEvent.press(screen.getByText('Choose from Gallery'));

    await screen.findByText('Choose another');
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('discards the photo and hint on back', async () => {
    const screen = await takePhoto();
    fireEvent.changeText(screen.getByLabelText('Hint'), 'soup');

    fireEvent.press(screen.getByLabelText('Back'));
    expect(screen.getByText('Choose from Gallery')).toBeTruthy();

    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(photoResult('file://other.jpg'));
    fireEvent.press(screen.getByText('Choose from Gallery'));

    await screen.findByText('Choose another');
    expect(screen.getByLabelText('Hint').props.value).toBe('');
  });

  it('works the same way when adding a recipe ingredient', async () => {
    jest.mocked(processFoodImage).mockRejectedValueOnce(new Error('Nope.'));
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce(photoResult('file://oats.jpg'));
    const screen = render(<AddIngredient navigation={navigation} route={route} />);
    fireEvent.press(screen.getByText('AI Photo'));
    fireEvent.press(screen.getByText('Choose from Gallery'));

    fireEvent.changeText(await screen.findByLabelText('Hint'), 'oats');
    fireEvent.press(screen.getByText('Analyze with AI'));

    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(processFoodImage).toHaveBeenCalledWith('file://oats.jpg', 'oats');
    expect(screen.getByLabelText('Hint').props.value).toBe('oats');
  });
});
