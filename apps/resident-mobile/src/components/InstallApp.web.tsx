import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Button, Card, colors } from './ui.tsx';
import { canPromptInstall, isInstalled, onInstallChange, promptInstall } from '../lib/pwa.web';

export function InstallApp() {
  const [, refresh] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  useEffect(() => onInstallChange(() => refresh((n) => n + 1)), []);
  if (isInstalled()) return null;
  return <Card>
    <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 5 }}>Save Colonize as an app</Text>
    <Text style={{ color: colors.textMuted, lineHeight: 20, marginBottom: 12 }}>Open it from your home screen or desktop. An internet connection is required.</Text>
    {canPromptInstall() ? <Button label="Install app" onPress={() => void promptInstall()} /> : <Button label="How to install" variant="secondary" onPress={() => setShowHelp(!showHelp)} />}
    {showHelp ? <Text style={{ color: colors.textMuted, lineHeight: 21, marginTop: 10 }}>iPhone or iPad: in Safari, tap Share, then Add to Home Screen. Android: use your browser menu and choose Install app or Add to Home screen. Desktop: use the install icon in the address bar or your browser menu. Availability depends on your browser.</Text> : null}
  </Card>;
}
