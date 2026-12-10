import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  width?: number;
};

// The first box to type in, which a form in a dialog opens in, rather than on the close button.
const FIRST_FIELD = "form input:not([type=radio]):not([type=checkbox]), form textarea, form select";

/** A dialog on Radix (R-FORM-01). */
export function Dialog({ open, onOpenChange, title, description, children, width }: Props) {
  const content = useRef<HTMLDivElement>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="overlay" />
        <RadixDialog.Content
          ref={content}
          onOpenAutoFocus={(event) => {
            const field = content.current?.querySelector<HTMLElement>(FIRST_FIELD);
            if (!field) return; // Radix's own choice: the first thing that takes focus
            event.preventDefault();
            field.focus();
          }}
          className="dialog"
          style={width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined}
        >
          <RadixDialog.Title>{title}</RadixDialog.Title>
          {description ? (
            <RadixDialog.Description className="dialog-desc">{description}</RadixDialog.Description>
          ) : (
            <RadixDialog.Description className="visually-hidden">{title}</RadixDialog.Description>
          )}
          <RadixDialog.Close className="icon-btn close" aria-label="Close dialog">
            <X size={18} />
          </RadixDialog.Close>
          {children}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
