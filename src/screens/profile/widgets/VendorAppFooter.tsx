import React from 'react';
import { View, Text, StyleSheet, NativeModules } from 'react-native';
import Constants from 'expo-constants';

interface Props {
  version?: string;
  build?: string;
}

const NATIVE_UPDATE_CONSTANTS = NativeModules?.InAppUpdate?.getConstants?.();
const RESOLVED_VERSION =
  String(NATIVE_UPDATE_CONSTANTS?.versionName || Constants.expoConfig?.version || '1.0.9');
const RESOLVED_BUILD =
  String(NATIVE_UPDATE_CONSTANTS?.versionCode || Constants.expoConfig?.android?.versionCode || '10');

export const VendorAppFooter: React.FC<Props> = ({
  version = RESOLVED_VERSION,
  build = RESOLVED_BUILD,
}) => {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        DusMint Partner App v{version} ({build})
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 24,
    marginBottom: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 11,
    color: '#94A3B8',
    fontFamily: 'PlusJakartaSans-Medium',
  },
});
