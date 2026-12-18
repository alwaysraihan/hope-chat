import { useAppTheme } from '../../../context/ThemeContext';

/** Text and fill colours for status chips and notes; light values are AA on their tint. */
export function useBookingTones() {
  const { isDark, colors: c } = useAppTheme();
  return {
    okFg: isDark ? c.success : '#0F6B49',
    okBg: 'rgba(31,179,122,0.14)',
    waitFg: isDark ? c.warning : '#7A4E00',
    waitBg: 'rgba(255,159,10,0.16)',
    neutralFg: c.textPrimary,
    neutralBg: c.surface2,
    dangerFg: isDark ? c.error : '#C8202F',
    star: isDark ? c.warning : '#B26A00',
    joinGreen: '#137A52',
  };
}
