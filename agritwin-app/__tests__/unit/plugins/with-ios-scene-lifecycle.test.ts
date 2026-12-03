type PluginConfig = {
  modResults: {
    language: string;
    contents: string;
    UIApplicationSceneManifest?: unknown;
  };
};

jest.mock('expo/config-plugins', () => ({
  withAppDelegate: (
    config: PluginConfig,
    action: (config: PluginConfig) => PluginConfig,
  ) => action(config),
  withInfoPlist: (
    config: PluginConfig,
    action: (config: PluginConfig) => PluginConfig,
  ) => action(config),
}));

const withSceneLifecycle =
  require('../../../plugins/with-ios-scene-lifecycle.js') as (
    config: PluginConfig,
  ) => PluginConfig;

const swiftDelegate = `class AppDelegate {
  var window: UIWindow?
  func start() {
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
  }
}`;

function config(contents = swiftDelegate, language = 'swift'): PluginConfig {
  return { modResults: { language, contents } };
}

describe('iOS scene lifecycle config plugin', () => {
  it('moves React Native startup into the scene delegate and declares the scene', () => {
    const result = withSceneLifecycle(config());
    expect(result.modResults.contents).toContain(
      'class SceneDelegate: UIResponder, UIWindowSceneDelegate',
    );
    expect(result.modResults.contents).toContain(
      'sceneLaunchOptions = launchOptions',
    );
    expect(result.modResults.contents).not.toContain(
      'window = UIWindow(frame: UIScreen.main.bounds)',
    );
    expect(result.modResults.UIApplicationSceneManifest).toEqual({
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    });
  });

  it('is idempotent when Expo applies the plugin again', () => {
    const once = withSceneLifecycle(config());
    const twice = withSceneLifecycle(once);
    expect(
      twice.modResults.contents.match(/class SceneDelegate:/g),
    ).toHaveLength(1);
  });

  it('rejects a non-Swift AppDelegate or an incompatible Expo template', () => {
    expect(() => withSceneLifecycle(config(swiftDelegate, 'objc'))).toThrow(
      'requires a Swift AppDelegate',
    );
    expect(() => withSceneLifecycle(config('class AppDelegate {}'))).toThrow(
      'Expo changed the generated AppDelegate',
    );
  });
});
