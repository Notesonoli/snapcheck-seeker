import { PortalHost } from '@rn-primitives/portal'
import { useFonts } from 'expo-font'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { useCallback } from 'react'
import * as SplashScreen from 'expo-splash-screen'
import { View } from 'react-native'
import SnapCheckApp from '../src/SnapCheckApp'

SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [loaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  })

  const onLayoutRootView = useCallback(async () => {
    if (loaded) {
      await SplashScreen.hideAsync()
    }
  }, [loaded])

  if (!loaded) {
    return null
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0E14' }} onLayout={onLayoutRootView}>
      <AppProviders>
        <SnapCheckApp />
        <StatusBar style="light" />
      </AppProviders>
      <PortalHost />
    </View>
  )
}
