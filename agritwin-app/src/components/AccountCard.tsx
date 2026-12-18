import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { OptionChip } from '@/components/OptionChip';
import { Colors } from '@/constants/theme';
import { isAuthError, updateMe, updateMyEmail, type Me } from '@/services/api';
import { clearAuth } from '@/services/auth';
import { saveLanguage } from '@/services/language';
import { meQuery, queryKeys } from '@/services/queries';
import { queryClient } from '@/services/queryClient';
import { styles } from '@/styles/settings.styles';

const LANGUAGES = [
  { value: 'ca', labelKey: 'languages.catalan' },
  { value: 'es', labelKey: 'languages.spanish' },
  { value: 'en', labelKey: 'languages.english' },
  { value: 'it', labelKey: 'languages.italian' },
] as const;

type AccountCardProps = Readonly<{
  /** The garden (weather) alerts. A provider has no garden, so no alerts. */
  showGardenAlerts?: boolean;
}>;

export function AccountCard({ showGardenAlerts = true }: AccountCardProps) {
  const { t, i18n } = useTranslation();
  // The profile from the cache is shown at once, then refreshed below.
  const [me, setMe] = useState<Me | null>(
    () => queryClient.getQueryData<Me>(queryKeys.me) ?? null,
  );

  /** Shows the profile and keeps the shared cache equal to it. */
  function rememberMe(next: Me) {
    setMe(next);
    queryClient.setQueryData(queryKeys.me, next);
  }
  const [errorMessage, setErrorMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  // The chip turns green from this, on the same tap that changes the language.
  const [pickedLanguage, setPickedLanguage] = useState<string | null>(null);
  const pickedLanguageRef = useRef<string | null>(null);

  function languageCode(value: string | null | undefined) {
    return (value ?? '').slice(0, 2).toLowerCase();
  }

  const activeLanguage = languageCode(
    pickedLanguage ?? me?.language ?? i18n.language,
  );

  useEffect(() => {
    async function loadMe() {
      try {
        const data = await queryClient.query({
          ...meQuery(),
          staleTime: 0,
        });
        const picked = pickedLanguageRef.current;
        const profileLanguage = languageCode(data.language);
        // A slow profile response must not paint the previous language
        // over the one the user just chose.
        rememberMe(
          picked && profileLanguage !== picked
            ? { ...data, language: picked }
            : data,
        );
        if (
          !picked &&
          data.language &&
          profileLanguage !== languageCode(i18n.language)
        ) {
          await i18n.changeLanguage(data.language);
        }
        if (data.language) {
          await saveLanguage(picked ?? data.language);
        }
      } catch (error) {
        if (isAuthError(error)) {
          await clearAuth();
          router.replace('/auth/login');
          return;
        }
        setErrorMessage(
          error instanceof Error
            ? t(error.message)
            : t('settings.errors.loadProfile'),
        );
      }
    }

    void loadMe();
    // Load once when opening the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveProfile(next: Me) {
    try {
      setSaving(true);
      setErrorMessage('');
      const saved = await updateMe({
        name: next.name,
        language: next.language,
        notifications_enabled: next.notifications_enabled,
        weather_alerts_enabled: next.weather_alerts_enabled,
      });
      rememberMe(saved);
      return true;
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.errors.saveProfile'),
      );
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function savePrefs(next: Me) {
    rememberMe(next);
    await saveProfile(next);
  }

  async function handleLanguageChange(value: string) {
    if (!me || value === activeLanguage) {
      return;
    }
    pickedLanguageRef.current = value;
    setPickedLanguage(value);
    await i18n.changeLanguage(value);
    await saveLanguage(value);
    await savePrefs({ ...me, language: value });
  }

  async function handleLogout() {
    await clearAuth();
    router.replace('/auth/login');
  }

  function openNameEdit() {
    setEditingEmail(false);
    setNameDraft(me?.name ?? '');
    setEditingName(true);
    setErrorMessage('');
  }

  function openEmailEdit() {
    setEditingName(false);
    setEmailDraft(me?.email ?? '');
    setEditingEmail(true);
    setErrorMessage('');
  }

  async function handleSaveName() {
    const next = nameDraft.trim();
    if (!next) {
      setErrorMessage(t('settings.errors.nameRequired'));
      return;
    }
    if (me && (await saveProfile({ ...me, name: next }))) {
      setEditingName(false);
    }
  }

  async function handleSaveEmail() {
    const next = emailDraft.trim().toLowerCase();
    if (!next.includes('@') || !next.includes('.')) {
      setErrorMessage(t('settings.errors.invalidEmail'));
      return;
    }

    try {
      setSaving(true);
      setErrorMessage('');
      rememberMe(await updateMyEmail(next));
      setEditingEmail(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? t(error.message)
          : t('settings.errors.changeEmail'),
      );
    } finally {
      setSaving(false);
    }
  }

  function renderEditor(
    label: string,
    value: string,
    onChange: (text: string) => void,
    onCancel: () => void,
    onSave: () => void,
    email = false,
  ) {
    return (
      <View style={styles.languageBlock}>
        <Text style={styles.editLabel}>{label}</Text>
        <TextInput
          style={styles.accountInput}
          value={value}
          onChangeText={onChange}
          autoCapitalize={email ? 'none' : 'sentences'}
          autoCorrect={false}
          keyboardType={email ? 'email-address' : 'default'}
          editable={!saving}
        />
        <View style={styles.accountButtons}>
          <Pressable
            style={[styles.accountButton, styles.accountCancel]}
            onPress={onCancel}
            disabled={saving}
          >
            <Text style={styles.accountCancelText}>{t('settings.cancel')}</Text>
          </Pressable>
          <Pressable
            style={[styles.accountButton, styles.accountAccept]}
            onPress={onSave}
            disabled={saving}
          >
            <Text style={styles.accountAcceptText}>{t('settings.accept')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  function renderRow(
    label: string,
    value: string,
    onPress: () => void,
    icon: 'create-outline' | 'chevron-forward' = 'create-outline',
  ) {
    return (
      <Pressable style={styles.editRow} onPress={onPress}>
        <View style={styles.editText}>
          <Text style={styles.editLabel}>{label}</Text>
          <Text style={styles.editValue}>{value}</Text>
        </View>
        <Ionicons name={icon} size={18} color={Colors.light.primary} />
      </Pressable>
    );
  }

  return (
    <View style={styles.sections}>
      {errorMessage ? (
        <Text style={styles.errorText}>{errorMessage}</Text>
      ) : null}

      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>{t('settings.profile')}</Text>

        {editingName
          ? renderEditor(
              t('settings.profileName'),
              nameDraft,
              setNameDraft,
              () => setEditingName(false),
              () => void handleSaveName(),
            )
          : renderRow(t('settings.profileName'), me?.name ?? '…', openNameEdit)}

        {editingEmail
          ? renderEditor(
              t('settings.email'),
              emailDraft,
              setEmailDraft,
              () => setEditingEmail(false),
              () => void handleSaveEmail(),
              true,
            )
          : renderRow(t('settings.email'), me?.email ?? '…', openEmailEdit)}
      </View>

      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>{t('settings.password')}</Text>
        {renderRow(
          t('settings.password'),
          t('settings.changePassword'),
          () => router.push('/change-password'),
          'chevron-forward',
        )}
      </View>

      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>{t('settings.language')}</Text>
        <View style={styles.languageGrid}>
          {LANGUAGES.map((language) => (
            <OptionChip
              key={language.value}
              label={t(language.labelKey)}
              selected={activeLanguage === language.value}
              onPress={() => void handleLanguageChange(language.value)}
              style={styles.chip}
              selectedStyle={styles.chipSelected}
              textStyle={styles.chipText}
              selectedTextStyle={styles.chipTextSelected}
            />
          ))}
        </View>
      </View>

      <View style={styles.profileCard}>
        <Text style={styles.sectionTitle}>{t('settings.preferences')}</Text>

        <View style={styles.editRow}>
          <Text style={styles.editValue}>{t('settings.notifications')}</Text>
          <Switch
            value={me?.notifications_enabled ?? true}
            onValueChange={(value) =>
              me
                ? void savePrefs({ ...me, notifications_enabled: value })
                : undefined
            }
            disabled={!me || saving}
            trackColor={{
              false: Colors.light.border,
              true: Colors.light.primary,
            }}
          />
        </View>

        {showGardenAlerts ? (
          <View testID="account-garden-alerts" style={styles.editRow}>
            <Text style={styles.editValue}>{t('settings.weatherAlerts')}</Text>
            <Switch
              value={me?.weather_alerts_enabled ?? true}
              onValueChange={(value) =>
                me
                  ? void savePrefs({ ...me, weather_alerts_enabled: value })
                  : undefined
              }
              disabled={!me || saving}
              trackColor={{
                false: Colors.light.border,
                true: Colors.light.primary,
              }}
            />
          </View>
        ) : null}
      </View>

      <Pressable style={styles.logoutButton} onPress={handleLogout}>
        <Image
          source={require('@assets/images/logout.png')}
          style={styles.logoutIcon}
        />
        <Text style={styles.logoutText}>{t('settings.logout')}</Text>
      </Pressable>
    </View>
  );
}
