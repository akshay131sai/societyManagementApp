import { Popup } from "@sekizlipenguen/react-native-popup-confirm-toast";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { COLORS } from "../theme";

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

/**
 * Show a confirmation dialog using react-native-popup-confirm-toast.
 * Replaces native Alert.alert confirmation dialogs so styling is consistent
 * across Android and iOS.
 */
export function showConfirm({
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmOptions): void {
  const accent = destructive ? COLORS.danger : COLORS.primary;
  Popup.show({
    type: "confirm",
    title,
    textBody: message,
    buttonText: confirmText,
    confirmText: cancelText,
    closeOnPressMask: true,
    callback: () => {
      Popup.hide();
      onConfirm();
    },
    cancelCallback: () => {
      Popup.hide();
      onCancel?.();
    },
    okButtonStyle: { backgroundColor: accent },
    okButtonTextStyle: { color: "#FFFFFF" },
    confirmButtonStyle: { borderColor: COLORS.border, backgroundColor: COLORS.surface },
    confirmButtonTextStyle: { color: COLORS.text },
    titleTextStyle: { color: COLORS.text },
    descTextStyle: { color: COLORS.textMuted },
  });
}

export interface ActionSheetOption {
  text: string;
  destructive?: boolean;
  onPress: () => void;
}

interface ActionSheetBodyProps {
  title: string;
  message?: string;
  options: ActionSheetOption[];
}

function ActionSheetBody({ title, message, options }: ActionSheetBodyProps) {
  return (
    <View style={styles.sheet}>
      <Text style={styles.sheetTitle}>{title}</Text>
      {message ? <Text style={styles.sheetMessage}>{message}</Text> : null}
      <View style={styles.sheetOptions}>
        {options.map((option) => (
          <Pressable
            key={option.text}
            accessibilityRole="button"
            style={({ pressed }) => [styles.sheetOption, pressed && styles.sheetOptionPressed]}
            onPress={() => {
              Popup.hide();
              option.onPress();
            }}
          >
            <Text style={[styles.sheetOptionText, option.destructive && styles.sheetOptionDanger]}>
              {option.text}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.sheetCancel, pressed && styles.sheetOptionPressed]}
        onPress={() => Popup.hide()}
      >
        <Text style={styles.sheetCancelText}>Cancel</Text>
      </Pressable>
    </View>
  );
}

/**
 * Show a multi-option action sheet inside the same popup system
 * (used for photo options where native Alert only supports a flat list).
 */
export function showActionSheet(
  title: string,
  message: string | undefined,
  options: ActionSheetOption[],
): void {
  Popup.show({
    type: "confirm",
    closeOnPressMask: true,
    bodyComponent: () => <ActionSheetBody title={title} message={message} options={options} />,
    bodyComponentForce: true,
  });
}

const styles = StyleSheet.create({
  sheet: {
    width: "100%",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.text,
    textAlign: "center",
  },
  sheetMessage: {
    marginTop: 6,
    fontSize: 14,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  sheetOptions: {
    marginTop: 18,
    gap: 10,
  },
  sheetOption: {
    minHeight: 46,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  sheetOptionPressed: {
    backgroundColor: COLORS.surfaceAlt,
  },
  sheetOptionText: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary,
  },
  sheetOptionDanger: {
    color: COLORS.danger,
  },
  sheetCancel: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetCancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.textMuted,
  },
});
