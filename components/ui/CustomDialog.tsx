import { createThemedStyles, useColors } from "@/components/ui/BudgettTheme";
import { foregroundOnTint, Shape, Spacing, Typography } from "@/constants/theme";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import React from "react";
import {
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from "react-native";


export interface DialogButton {
  text: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  backgroundColor?: string;
  textColor?: string;
}

interface CustomDialogProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  message?: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  iconColor?: string;
  buttons: DialogButton[];
}

export function CustomDialog({
  visible,
  onClose,
  title,
  message,
  icon,
  iconColor: suppliedIconColor,
  buttons,
}: CustomDialogProps) {
  const Colors = useColors();
  const iconColor = suppliedIconColor ?? Colors.primary.main;
  const styles = useStyles();
  if (!visible) return null;

  const getButtonStyle = (variant: DialogButton["variant"] = "secondary") => {
    switch (variant) {
      case "primary":
        return { backgroundColor: Colors.primary.main, textColor: Colors.primary.onMain };
      case "danger":
        return { backgroundColor: Colors.error, textColor: Colors.onError };
      case "ghost":
        return {
          backgroundColor: "transparent",
          textColor: Colors.text.secondary,
        };
      default:
        return {
          backgroundColor: Colors.surface.containerHigh,
          textColor: Colors.text.primary,
        };
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.dialog} accessibilityViewIsModal>
              {/* Icon */}
              {icon && (
                <View
                  style={[
                    styles.iconContainer,
                    { backgroundColor: Colors.surface.containerHighest },
                  ]}
                >
                  <MaterialCommunityIcons name={icon} size={28} color={iconColor} />
                </View>
              )}

              {/* Title */}
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>

              {/* Message */}
              {message && <Text style={styles.message}>{message}</Text>}

              {/* Buttons */}
              <View style={styles.buttonContainer}>
                {buttons.map((button, index) => {
                  const style = getButtonStyle(button.variant);
                  const backgroundColor = button.backgroundColor || style.backgroundColor;
                  const textColor = button.textColor ?? (button.backgroundColor
                    ? foregroundOnTint(button.backgroundColor, style.textColor) : style.textColor);
                  return (
                    <TouchableOpacity
                      key={index}
                      style={[
                        styles.button,
                        { backgroundColor },
                        buttons.length === 1 && styles.singleButton,
                      ]}
                      accessibilityRole="button"
                      onPress={button.onPress}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.buttonText, { color: textColor }]}>
                        {button.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

// Confirmation dialog helper
interface ConfirmDialogProps {
  visible: boolean;
  onClose?: () => void;
  onConfirm: () => void;
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;

  variant?: "danger" | "primary";
  confirmColor?: string;
  icon?: any;
  iconColor?: string;
  onCancel?: () => void;
  loading?: boolean;
}

export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "primary",
  confirmColor,
  icon,
  iconColor,
  onCancel,
  loading,
}: ConfirmDialogProps) {
  const Colors = useColors();
  const handleClose = onCancel || onClose || (() => {});
  
  return (
    <CustomDialog
      visible={visible}
      onClose={handleClose}
      title={title}
      message={message}
      icon={icon || (variant === "danger" ? "alert-outline" : "help-circle-outline")}
      iconColor={iconColor || (variant === "danger" ? Colors.error : Colors.primary.main)}
      buttons={[
        { text: cancelText, onPress: handleClose, variant: "ghost" },
        {
          text: loading ? "Please wait..." : confirmText,
          onPress: onConfirm,
          variant: variant === "danger" ? "danger" : "primary",
          backgroundColor: confirmColor,
        },
      ]}
    />
  );
}

const useStyles = createThemedStyles(Colors => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  dialog: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: Colors.surface.containerHigh,
    borderRadius: Shape.xxl,
    padding: Spacing.xl,
    alignItems: "center",
    // Shadow
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: Shape.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  title: {
    ...Typography.headlineMedium,
    color: Colors.text.primary,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  message: {
    ...Typography.bodyMedium,
    color: Colors.text.secondary,
    textAlign: "center",
    marginBottom: Spacing.xl,
    lineHeight: 22,
  },
  buttonContainer: {
    flexDirection: "row",
    gap: Spacing.md,
    width: "100%",
  },
  button: {
    flex: 1,
    paddingVertical: Spacing.md + 2,
    paddingHorizontal: Spacing.lg,
    borderRadius: Shape.full,
    alignItems: "center",
    justifyContent: "center",
  },
  singleButton: {
    flex: 0,
    minWidth: 120,
  },
  buttonText: {
    ...Typography.labelLarge,
    fontWeight: "600",
  },
}));
