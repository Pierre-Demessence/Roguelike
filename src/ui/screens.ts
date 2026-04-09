type ScreenId = 'main-menu' | 'pause-menu' | 'settings-screen' | 'death-screen';

export function showScreen(id: ScreenId): void {
  document.getElementById(id)?.removeAttribute('hidden');
}

export function hideScreen(id: ScreenId): void {
  document.getElementById(id)?.setAttribute('hidden', '');
}

export function hideAllScreens(): void {
  const ids: ScreenId[] = ['main-menu', 'pause-menu', 'settings-screen', 'death-screen'];
  for (const id of ids) hideScreen(id);
}
