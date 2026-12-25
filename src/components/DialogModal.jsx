import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const SIZE_CLASSES = Object.freeze({
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl"
});

function isOutsideDialogRect(dialogEl, clientX, clientY) {
  const rect = dialogEl.getBoundingClientRect();
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

export function DialogModal({
  open = false,
  onClose,
  title,
  badge = null,
  subtitle = null,
  headerLeading = null,
  subheader = null,
  footer = null,
  size = "md",
  closeLabel = "Tutup dialog",
  closeOnBackdrop = true,
  closeOnEscape = true,
  disableClose = false,
  showCloseButton = true,
  bodyClassName = "p-4 sm:p-6",
  className = "",
  ariaLabel = "Dialog",
  initialFocusRef = null,
  children
}) {
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);
  const pointerDownOutsideRef = useRef(false);
  const closingByPropRef = useRef(false);
  const openRef = useRef(open);
  const onCloseRef = useRef(onClose);
  const disableCloseRef = useRef(disableClose);
  const closeOnEscapeRef = useRef(closeOnEscape);

  const titleId = useId();
  const subtitleId = useId();

  useEffect(() => {
    openRef.current = open;
    onCloseRef.current = onClose;
    disableCloseRef.current = disableClose;
    closeOnEscapeRef.current = closeOnEscape;
  }, [open, onClose, disableClose, closeOnEscape]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return undefined;
    }

    if (open) {
      closingByPropRef.current = false;
      if (!dialog.open) {
        const active = document.activeElement;
        previousFocusRef.current =
          active && typeof active.focus === "function" ? active : null;
        try {
          dialog.showModal();
        } catch {
          return undefined;
        }
        if (initialFocusRef?.current && typeof initialFocusRef.current.focus === "function") {
          window.requestAnimationFrame(() => {
            initialFocusRef.current?.focus();
          });
        }
      }
      return undefined;
    }

    if (dialog.open) {
      closingByPropRef.current = true;
      dialog.close();
    }

    const prevEl = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prevEl && prevEl.isConnected && typeof prevEl.focus === "function") {
      window.requestAnimationFrame(() => {
        prevEl.focus();
      });
    }

    return undefined;
  }, [open, initialFocusRef]);

  useEffect(() => {
    const dialog = dialogRef.current;
    return () => {
      if (dialog?.open) {
        closingByPropRef.current = true;
        dialog.close();
      }
      const prevEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prevEl && prevEl.isConnected && typeof prevEl.focus === "function") {
        window.requestAnimationFrame(() => {
          prevEl.focus();
        });
      }
    };
  }, []);

  function handlePointerDown(event) {
    const dialog = dialogRef.current;
    if (!dialog) {
      pointerDownOutsideRef.current = false;
      return;
    }
    pointerDownOutsideRef.current =
      event.target === dialog &&
      isOutsideDialogRect(dialog, event.clientX, event.clientY);
  }

  function handleClick(event) {
    const startedOutside = pointerDownOutsideRef.current;
    pointerDownOutsideRef.current = false;
    if (!startedOutside || !closeOnBackdrop || disableClose || event.detail === 0) {
      return;
    }
    const dialog = dialogRef.current;
    if (
      dialog &&
      event.target === dialog &&
      isOutsideDialogRect(dialog, event.clientX, event.clientY)
    ) {
      onCloseRef.current?.();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Escape" && (disableClose || !closeOnEscape)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function handleCancel(event) {
    event.preventDefault();
    if (closeOnEscape && !disableClose) {
      onCloseRef.current?.();
    }
  }

  function handleNativeClose() {
    if (closingByPropRef.current) {
      closingByPropRef.current = false;
      return;
    }
    if (openRef.current && !disableCloseRef.current && closeOnEscapeRef.current) {
      onCloseRef.current?.();
      return;
    }
    if (openRef.current && dialogRef.current && !dialogRef.current.open) {
      try {
        dialogRef.current.showModal();
      } catch {
        return;
      }
    }
  }

  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const hasHeader = Boolean(title || subtitle || badge || headerLeading || showCloseButton);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={title ? titleId : undefined}
      aria-label={!title ? ariaLabel : undefined}
      aria-describedby={subtitle ? subtitleId : undefined}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      className={`m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-0 text-slate-900 shadow-2xl open:flex open:motion-safe:animate-modal-pop dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-100 sm:w-[calc(100%-2rem)] ${sizeClass} ${className}`}
    >
      {open ? (
        <div className="flex max-h-[90dvh] min-h-0 w-full flex-col overflow-hidden">
          {hasHeader && (
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 dark:border-slate-800 sm:px-6">
              <div className="flex min-w-0 flex-1 flex-wrap items-start gap-3">
                {headerLeading && <div className="shrink-0">{headerLeading}</div>}
                <div className="min-w-0 flex-1">
                  {(title || badge) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {title && (
                        <h2
                          id={titleId}
                          className="min-w-0 break-words text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg"
                        >
                          {title}
                        </h2>
                      )}
                      {badge &&
                        (typeof badge === "string" ? (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:border-blue-800/80 dark:bg-blue-950/70 dark:text-blue-300">
                            {badge}
                          </span>
                        ) : (
                          badge
                        ))}
                    </div>
                  )}
                  {subtitle && (
                    <p
                      id={subtitleId}
                      className="mt-0.5 break-words text-xs leading-relaxed text-slate-500 dark:text-slate-400"
                    >
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              {showCloseButton && (
                <button
                  type="button"
                  onClick={() => {
                    if (!disableClose) {
                      onCloseRef.current?.();
                    }
                  }}
                  disabled={disableClose}
                  aria-label={closeLabel}
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition-colors duration-150 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {subheader && (
            <div className="shrink-0 border-b border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/50 sm:px-6">
              {subheader}
            </div>
          )}

          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain custom-scrollbar ${bodyClassName}`}>
            {children}
          </div>

          {footer && (
            <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/80 sm:px-6">
              {footer}
            </div>
          )}
        </div>
      ) : null}
    </dialog>
  );
}

export default DialogModal;