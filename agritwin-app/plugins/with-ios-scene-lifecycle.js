const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

const marker = '// AgriTwin UIScene lifecycle';

const sceneDelegate = `
${marker}
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    var launchOptions = appDelegate.sceneLaunchOptions ?? [:]
    if let context = connectionOptions.urlContexts.first {
      launchOptions[.url] = context.url
    }
    if let activity = connectionOptions.userActivities.first {
      launchOptions[.userActivityDictionary] = [UIApplication.LaunchOptionsKey.userActivityType: activity.activityType]
    }
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)

    for context in connectionOptions.urlContexts {
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])
    }
    for activity in connectionOptions.userActivities {
      _ = appDelegate.application(
        UIApplication.shared, continue: activity, restorationHandler: { _ in })
    }
  }

  func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    for context in contexts {
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: [:])
    }
  }

  func scene(_ scene: UIScene, continue activity: NSUserActivity) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    _ = appDelegate.application(
      UIApplication.shared, continue: activity, restorationHandler: { _ in })
  }
}
`;

function withSceneAppDelegate(config) {
  return withAppDelegate(config, (result) => {
    if (result.modResults.language !== 'swift') {
      throw new Error('AgriTwin scene lifecycle requires a Swift AppDelegate');
    }
    let contents = result.modResults.contents;
    if (contents.includes(marker)) return result;

    const windowLine =
      /^\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\r?\n/m;
    const startReactNative =
      /^\s*factory\.startReactNative\(\r?\n\s*withModuleName: "main",\r?\n\s*in: window,\r?\n\s*launchOptions: launchOptions\)\r?\n/m;
    const windowProperty = '  var window: UIWindow?\n';
    if (
      !windowLine.test(contents) ||
      !startReactNative.test(contents) ||
      !contents.includes(windowProperty)
    ) {
      throw new Error(
        'Expo changed the generated AppDelegate; update the scene lifecycle plugin',
      );
    }
    contents = contents
      .replace(windowLine, '    sceneLaunchOptions = launchOptions\n')
      .replace(startReactNative, '')
      .replace(
        windowProperty,
        windowProperty +
          '  var sceneLaunchOptions: [UIApplication.LaunchOptionsKey: Any]?\n',
      );
    result.modResults.contents = contents + sceneDelegate;
    return result;
  });
}

function withSceneManifest(config) {
  return withInfoPlist(config, (result) => {
    result.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          {
            UISceneConfigurationName: 'Default Configuration',
            UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
          },
        ],
      },
    };
    return result;
  });
}

module.exports = (config) => withSceneManifest(withSceneAppDelegate(config));
