import type { JSX } from 'react';
import logo from './logo.png';

export function CareMateLogo({ height = 40 }: { height?: number }): JSX.Element {
  return <img className="caremate-logo" src={logo} alt="CareMate Laboratory" style={{ height, width: 'auto' }} />;
}
