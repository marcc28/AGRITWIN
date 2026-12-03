import React from 'react';
import * as ImagePicker from 'expo-image-picker';

import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { GardenPhotoPicker } from '../../../src/components/GardenPhotoPicker';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const picker = ImagePicker as jest.Mocked<typeof ImagePicker>;

function renderPicker(onChange = jest.fn(), onError = jest.fn()) {
  const view = render(
    <GardenPhotoPicker
      photoData={null}
      onChange={onChange}
      onError={onError}
      disabled={false}
      photoStyle={{}}
    />,
  );
  return { ...view, onChange, onError };
}

describe('GardenPhotoPicker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    picker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: true,
    } as ImagePicker.PermissionResponse);
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: true,
    } as ImagePicker.PermissionResponse);
  });

  it('removes a custom photo and restores the shared default', () => {
    const onChange = jest.fn();
    const { getByLabelText } = render(
      <GardenPhotoPicker
        photoData="data:image/png;base64,aGVsbG8="
        onChange={onChange}
        disabled={false}
        photoStyle={{}}
      />,
    );
    fireEvent.press(getByLabelText('settings.fieldExtras.removePhoto'));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('asks for camera permission and stores a valid JPEG as data', async () => {
    picker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: 'file:///photo.jpg',
          mimeType: 'image/jpeg',
          base64: 'aGVsbG8=',
        },
      ],
    } as ImagePicker.ImagePickerResult);
    const { getByLabelText, onChange } = renderPicker();
    fireEvent.press(getByLabelText('settings.fieldExtras.camera'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith('data:image/jpeg;base64,aGVsbG8='),
    );
    expect(picker.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(picker.launchCameraAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'], base64: true }),
    );
  });

  it('does not open the gallery when permission is denied', async () => {
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: false,
    } as ImagePicker.PermissionResponse);
    const { getByLabelText, onChange, onError } = renderPicker();
    fireEvent.press(getByLabelText('settings.fieldExtras.gallery'));
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(
        'settings.fieldExtras.photoPermission',
      ),
    );
    expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps the existing photo when selection is cancelled', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: true,
      assets: null,
    } as ImagePicker.ImagePickerResult);
    const { getByLabelText, onChange } = renderPicker();
    fireEvent.press(getByLabelText('settings.fieldExtras.gallery'));
    await waitFor(() =>
      expect(picker.launchImageLibraryAsync).toHaveBeenCalled(),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('rejects invalid formats and photos above the size limit', async () => {
    const { getByLabelText, onChange, onError } = renderPicker();
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [
        { uri: 'file:///photo.gif', mimeType: 'image/gif', base64: 'aGVsbG8=' },
      ],
    } as ImagePicker.ImagePickerResult);
    fireEvent.press(getByLabelText('settings.fieldExtras.gallery'));
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith('settings.fieldExtras.invalidPhoto'),
    );
    picker.launchImageLibraryAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: 'file:///photo.png',
          mimeType: 'image/png',
          base64: 'a'.repeat(7_000_001),
        },
      ],
    } as ImagePicker.ImagePickerResult);
    fireEvent.press(getByLabelText('settings.fieldExtras.gallery'));
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith('settings.fieldExtras.largePhoto'),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('infers PNG type when the picker omits the MIME type', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///PHOTO.PNG', base64: 'aGVsbG8=' }],
    } as ImagePicker.ImagePickerResult);
    const { getByLabelText, onChange } = renderPicker();
    fireEvent.press(getByLabelText('settings.fieldExtras.gallery'));
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith('data:image/png;base64,aGVsbG8='),
    );
  });
});
