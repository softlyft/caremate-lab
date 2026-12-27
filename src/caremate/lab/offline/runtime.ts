export function isDesktopApp(): boolean {
  return Boolean(window.caremateDesktop);
}

export async function desktopDeviceCode(): Promise<string | undefined> {
  return window.caremateDesktop?.deviceCode();
}

export async function requireDesktopOnline(action: string): Promise<void> {
  if (!window.caremateDesktop) {
    return;
  }
  const status = await window.caremateDesktop.status();
  if (!status.online) {
    throw new Error(`${action} needs an internet connection.`);
  }
}

export function isNetworkError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /failed to fetch|networkerror|network request failed|offline|econnrefused|load failed|err_internet|err_connection/i.test(
    text
  );
}
