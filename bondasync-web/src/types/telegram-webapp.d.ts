interface TelegramBackButton {
  show(): void;
  hide(): void;
  onClick(callback: () => void): void;
  offClick(callback: () => void): void;
}

interface TelegramHapticFeedback {
  impactOccurred(style: "light" | "medium" | "heavy" | "rigid" | "soft"): void;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe?: {
    start_param?: string;
  };
  colorScheme: "light" | "dark";
  themeParams: Record<string, string | undefined>;
  ready(): void;
  expand(): void;
  onEvent(eventType: string, callback: () => void): void;
  offEvent(eventType: string, callback: () => void): void;
  setHeaderColor?(color: string): void;
  openTelegramLink?(url: string): void;
  openLink?(url: string): void;
  BackButton: TelegramBackButton;
  HapticFeedback?: TelegramHapticFeedback;
}

interface Window {
  Telegram?: {
    WebApp?: TelegramWebApp;
  };
}
