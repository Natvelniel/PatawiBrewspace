'use client';

import { useEffect, useRef, type RefObject } from 'react';

// Shared modal stack so Escape only closes the top-most dialog and body scroll locks reliably.
const dialogStack: symbol[] = [];
let savedBodyOverflow: string | null = null;
let savedHtmlOverflow: string | null = null;

function pushDialog(token: symbol) {
  if (typeof document !== 'undefined' && dialogStack.length === 0) {
    savedHtmlOverflow = document.documentElement.style.overflow;
    savedBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  dialogStack.push(token);
}

function popDialog(token: symbol) {
  const idx = dialogStack.lastIndexOf(token);
  if (idx !== -1) {
    dialogStack.splice(idx, 1);
  }
  if (typeof document !== 'undefined' && dialogStack.length === 0) {
    document.documentElement.style.overflow = savedHtmlOverflow ?? '';
    document.body.style.overflow = savedBodyOverflow ?? '';
    savedHtmlOverflow = null;
    savedBodyOverflow = null;
  }
}

function isTopDialog(token: symbol): boolean {
  return dialogStack[dialogStack.length - 1] === token;
}

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => {
      if (el.closest('[hidden], [aria-hidden="true"]')) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
      // Keep jsdom compatibility where layout rects are all 0.
      const isJsdom = /jsdom/i.test(navigator.userAgent);
      if (!isJsdom && el.getClientRects().length === 0) return false;
      return true;
    },
  );
}

export function useDialogFocusRestore(
  isOpen: boolean,
  triggerElement?: HTMLElement | null,
) {
  const wasOpenRef = useRef(false);
  const restoreTargetRef = useRef<HTMLElement | null>(null);

  const captureOpener = (opener: HTMLElement | null) => {
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      restoreTargetRef.current = opener ?? triggerElement ?? null;
    }
  };

  useEffect(() => {
    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      const target = restoreTargetRef.current;
      restoreTargetRef.current = null;
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
    }
  }, [isOpen]);

  // Also restore focus on unmount (covers conditionally mounted modal content).
  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const target = restoreTargetRef.current;
        restoreTargetRef.current = null;
        if (target && typeof target.focus === 'function') {
          window.setTimeout(() => target.focus(), 0);
        }
      }
    };
  }, []);

  return captureOpener;
}

export function useDialogKeyTrap({
  dialogRef,
  initialFocusRef,
  triggerElement,
  onCaptureOpener,
  onClose,
}: {
  dialogRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  triggerElement?: HTMLElement | null;
  onCaptureOpener: (opener: HTMLElement | null) => void;
  onClose: () => void;
}) {
  const hasMountedFocusRef = useRef(false);
  const tokenRef = useRef<symbol>(Symbol('dialog'));

  useEffect(() => {
    const token = tokenRef.current;
    pushDialog(token);
    return () => {
      popDialog(token);
    };
  }, []);

  useEffect(() => {
    if (hasMountedFocusRef.current) return;
    hasMountedFocusRef.current = true;

    // Capture opener before moving focus into the dialog so Escape restores focus accurately.
    const opener =
      triggerElement ??
      (typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    onCaptureOpener(opener);

    if (initialFocusRef?.current) {
      initialFocusRef.current.focus();
    } else if (dialogRef.current) {
      const focusable = getFocusableElements(dialogRef.current);
      focusable[0]?.focus();
    }
  }, [dialogRef, initialFocusRef, triggerElement, onCaptureOpener]);

  useEffect(() => {
    const token = tokenRef.current;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog(token)) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = getFocusableElements(dialogRef.current);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [dialogRef, onClose]);
}
