"use client";

import { useT } from '@/context/I18nContext'
import { createContext, useContext, ReactNode } from "react";
import { useToast } from "@/hooks/use-toast";

type NotificationOptions = {
  title?: string;
  message?: string;
  type?: "info" | "success" | "error";
};

type NotificationContextValue = {
  showNotification: (opts: NotificationOptions) => void;
};

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
  const t = useT()
  const { toast } = useToast();

  const showNotification = (opts: NotificationOptions) => {
    toast({
      title: opts.title || (opts.type === "error" ? t('expedition.user.quoterequeststep.erreur') : "Notification"),
      description: opts.message,
      variant: opts.type === "error" ? "destructive" : "default",
    });
  };

  return (
    <NotificationContext.Provider value={{ showNotification }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    return {
      showNotification: (opts: NotificationOptions) => {
        if (typeof window !== "undefined") {
          console.warn("NotificationProvider missing:", opts);
        }
      },
    };
  }
  return ctx;
};

export default NotificationContext;
