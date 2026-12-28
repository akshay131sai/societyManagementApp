import { Toast } from "toastify-react-native";

type ToastKind = "success" | "error" | "warn" | "info";

export interface ToastOptions {
  duration?: number;
  onPress?: () => void;
}

function showToast(
  type: ToastKind,
  title: string,
  message?: string,
  options?: ToastOptions,
): void {
  Toast.show({
    type,
    text1: title,
    text2: message || undefined,
    position: "top",
    visibilityTime: options?.duration ?? (type === "error" ? 4200 : 3200),
    autoHide: true,
    useModal: true,
    onPress: options?.onPress,
  });
}

export function toastSuccess(title: string, message?: string, options?: ToastOptions): void {
  showToast("success", title, message, options);
}

export function toastError(title: string, message?: string, options?: ToastOptions): void {
  showToast("error", title, message, options);
}

export function toastWarning(title: string, message?: string, options?: ToastOptions): void {
  showToast("warn", title, message, options);
}

export function toastInfo(title: string, message?: string, options?: ToastOptions): void {
  showToast("info", title, message, options);
}
