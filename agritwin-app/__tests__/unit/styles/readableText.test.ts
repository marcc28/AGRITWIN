import { Colors } from '@/constants/theme';
import { getMarketPalette } from '@/styles/market.styles';
import { styles as diagnosis } from '@/styles/diagnosis.styles';
import { styles as home } from '@/styles/home.styles';
import { styles as password } from '@/styles/change-password.styles';
import { styles as tasks } from '@/styles/tasks.styles';

describe('readable text on the garden background', () => {
  it('keeps notes and supporting text dark enough to read', () => {
    expect(Colors.light.text).toBe('#29332C');
    expect(Colors.light.textSecondary).toBe('#3E5144');
    expect(Colors.light.textMuted).toBe('#46614F');
    expect(Colors.light.primary).toBe('#5F8068');
    expect(Colors.light.background).toBe('#E7E8D8');
  });

  it('uses those colours on the main tabs and on a form', () => {
    expect(home.date.color).toBe(Colors.light.textMuted);
    expect(home.workingOn.color).toBe(Colors.light.textSecondary);
    expect(tasks.dayName.color).toBe(Colors.light.textMuted);
    expect(diagnosis.placeholderText.color).toBe(Colors.light.textMuted);
    expect(getMarketPalette(Colors.light).muted).toBe(
      Colors.light.textSecondary,
    );
    expect(password.cancelText.color).toBe(Colors.light.primaryDark);
  });
});
