# Sprint 3 UI: profile and readable text

Related work: #319, #320, #325, #322, #323.

## What changed

Two visual changes. Account behaviour, navigation and stored data stay the same.

### Profile (#320)

The profile screen still has the same actions. They are no longer stacked in one card.

| Section     | What is in it                                                                                           |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Profile     | Name and email. The pencil still opens the editor.                                                      |
| Password    | Change password. It still opens the password screen. The icon is a chevron because it leaves this page. |
| Language    | Catalan, Spanish, English and Italian. The active language stays green.                                 |
| Preferences | Notifications, and weather alerts when the account has a garden.                                        |
| Log out     | Its own button, in the existing danger colours, so it is not another setting.                           |

A provider account still has no weather alerts and no garden picker. The avatar is still only a picture.

### Text colour (#325)

The page background stays `#E7E8D8` and the main text stays `#29332C`. Buttons and backgrounds were not recoloured.

Notes and supporting text were a grey-green that sat too close to that background. They now use darker greens from the same palette:

| Role                                | Before    | After     |
| ----------------------------------- | --------- | --------- |
| Supporting text                     | `#69736C` | `#3E5144` |
| Notes, dates, placeholders, hints   | `#8A928C` | `#46614F` |
| Small green links and status labels | `#5F8068` | `#46614F` |

`#46614F` is the green already used for titles. Body text, the primary button green `#5F8068`, and the beige background are unchanged.

The same note colour is used on Home, the task calendar, diagnosis, the market, crops, sensors, the profile and the forms (create a garden, edit, change password, sign up).

## What was not done

#321 asks for a new palette written on that issue and applied across the app. No palette is written there, so the brand colours were left as they are. Only the text that was hard to read was darkened.

## Checks

- Profile: language, password and log out still do what they did, and each sits in its own section.
- Colours: Home, tasks, diagnosis and market use the darker note colours. The change-password form uses the darker green for its cancel action.
