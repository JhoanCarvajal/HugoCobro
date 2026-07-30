export default {
  expo: {
    name: 'HugoCobro',
    slug: 'hugocobro',
    scheme: 'hugocobro',
    version: '0.1.0',
    orientation: 'portrait',
    icon: './assets/icon.png',
    userInterfaceStyle: 'light',
    ios: {
      supportsTablet: true,
    },
    android: {
      package: 'com.hugocobro.app',
      // Firebase nativo (google-services.json) solo si se inyecta por env (p. ej. en EAS).
      // La app usa el SDK JS de Firebase, así que no lo requiere para correr.
      ...(process.env.GOOGLE_SERVICES_JSON
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
        : {}),
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/android-icon-foreground.png',
        backgroundImage: './assets/android-icon-background.png',
        monochromeImage: './assets/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    web: {
      favicon: './assets/favicon.png',
    },
    plugins: ['expo-router'],
    owner: 'jhoanc',
    extra: {
      eas: {
        projectId: 'fba5ad91-65f7-45b8-9307-b28e68ac0a9a',
      },
    },
  },
};
