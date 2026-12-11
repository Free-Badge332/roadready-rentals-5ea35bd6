import React from "react";
import { Link } from "@tanstack/react-router";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShieldAlert, ShieldCheck, AlertTriangle, ArrowRight, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export type AntiFraudBannerContext =
  "checkout" | "rental_request" | "direct_payment" | "handover" | "general";

export interface AntiFraudBannerProps {
  context?: AntiFraudBannerContext;
  className?: string;
  showLinkToSafety?: boolean;
}

const CONTEXT_CONFIGS: Record<
  AntiFraudBannerContext,
  {
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    variant: "warning" | "shield" | "danger";
  }
> = {
  checkout: {
    title: "Platform Escrow Protection Active",
    description:
      "Never pay to personal accounts or unverified third parties. All payments and security deposits are held in platform escrow and released only after physical check-in handover.",
    icon: Lock,
    variant: "shield",
  },
  rental_request: {
    title: "Admin-Protected Rental Request",
    description:
      "Your request is reviewed by administration before being forwarded to the owner. Contact details remain strictly shielded until payment is confirmed to prevent off-platform scams.",
    icon: ShieldCheck,
    variant: "shield",
  },
  direct_payment: {
    title: "Warning: Off-Platform Payment Risks",
    description:
      "Paying outside FaydaRent or based solely on unverified transaction screenshots forfeits escrow protection, handover photo audits, and platform dispute coverage.",
    icon: AlertTriangle,
    variant: "warning",
  },
  handover: {
    title: "Physical Handover Security",
    description:
      "Never share your 6-digit handover passcode before in-person meeting and physical inspection. Both parties must take condition photos at check-in and check-out.",
    icon: ShieldAlert,
    variant: "warning",
  },
  general: {
    title: "FaydaRent Trust & Safety Advisory",
    description:
      "Never transfer funds directly to brokers ('delalas') or pay upfront viewing fees. Ensure all communication and agreements remain inside FaydaRent.",
    icon: ShieldCheck,
    variant: "shield",
  },
};

export function AntiFraudBanner({
  context = "general",
  className,
  showLinkToSafety = true,
}: AntiFraudBannerProps) {
  const config = CONTEXT_CONFIGS[context] ?? CONTEXT_CONFIGS.general;
  const Icon = config.icon;

  const toneClasses = {
    shield: "border-accent/30 bg-accent/5 text-foreground dark:border-accent/20 dark:bg-accent/10",
    warning:
      "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 dark:border-amber-500/20",
    danger: "border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/20",
  }[config.variant];

  const iconClasses = {
    shield: "text-accent",
    warning: "text-amber-600 dark:text-amber-400",
    danger: "text-destructive",
  }[config.variant];

  return (
    <Alert
      className={cn("relative overflow-hidden rounded-xl border p-3.5", toneClasses, className)}
    >
      <div className="flex items-start gap-3">
        <Icon className={cn("h-5 w-5 shrink-0 mt-0.5", iconClasses)} />
        <div className="space-y-1 text-xs">
          <AlertTitle className="font-semibold tracking-tight text-foreground text-xs flex items-center gap-1.5">
            {config.title}
          </AlertTitle>
          <AlertDescription className="text-muted-foreground leading-relaxed text-[11px]">
            {config.description}
            {showLinkToSafety && (
              <span className="block mt-1">
                <Link
                  to="/safety"
                  className="font-medium text-accent hover:underline inline-flex items-center gap-0.5"
                >
                  Learn more at Trust & Safety Center <ArrowRight className="h-3 w-3" />
                </Link>
              </span>
            )}
          </AlertDescription>
        </div>
      </div>
    </Alert>
  );
}
