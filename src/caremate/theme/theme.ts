import { createTheme, type MantineColorsTuple } from '@mantine/core';

const caremate: MantineColorsTuple = [
  '#e8f4ff',
  '#d2e8ff',
  '#a6d0fb',
  '#74b3f6',
  '#4a98f2',
  '#1f7aee',
  '#1565d8',
  '#0f4fb0',
  '#0b3a86',
  '#07285f',
];

const caremateTeal: MantineColorsTuple = [
  '#e7fbf6',
  '#c9f6ec',
  '#98ebd9',
  '#5fdbc0',
  '#2ec9a6',
  '#14b896',
  '#0e9a7c',
  '#0a7a62',
  '#065c49',
  '#033d31',
];

export const caremateTheme = createTheme({
  primaryColor: 'caremate',
  primaryShade: { light: 6, dark: 4 },
  colors: { caremate, caremateTeal },
  fontFamily: 'Manrope, Inter, system-ui, sans-serif',
  headings: {
    fontFamily: 'Manrope, Inter, system-ui, sans-serif',
    sizes: {
      h1: {
        fontSize: '1.25rem',
        fontWeight: '600',
        lineHeight: '1.3',
      },
    },
  },
  fontSizes: {
    xs: '0.75rem',
    sm: '0.875rem',
    md: '0.9375rem',
    lg: '1.0625rem',
    xl: '1.25rem',
  },
  defaultRadius: 'md',
  cursorType: 'pointer',
  activeClassName: '',
  components: {
    Button: { defaultProps: { radius: 'md' } },
    Paper: { defaultProps: { radius: 'lg' } },
    Card: { defaultProps: { radius: 'lg' } },
    TextInput: { defaultProps: { radius: 'md' } },
    PasswordInput: { defaultProps: { radius: 'md' } },
    Select: { defaultProps: { radius: 'md' } },
  },
});
