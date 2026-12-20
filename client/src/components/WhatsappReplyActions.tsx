import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';

interface WhatsappReplyActionsProps {
  text: string;
}

export function WhatsappReplyActions({ text }: WhatsappReplyActionsProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!copied && !copyFailed) return;
    const timer = window.setTimeout(() => {
      setCopied(false);
      setCopyFailed(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [copied, copyFailed]);

  const handleCopy = async () => {
    if (!text) return;
    setCopied(false);
    setCopyFailed(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
      <button
        type="button"
        onClick={handleCopy}
        disabled={!text}
        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-brand-forest/15 bg-white px-3 py-2 text-xs font-semibold text-brand-forest transition hover:border-brand-forest/30 hover:bg-brand-ivory disabled:opacity-50 sm:justify-start"
        aria-live="polite"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-700" />
            Copied
          </>
        ) : copyFailed ? (
          <>
            <Copy className="h-3.5 w-3.5 text-rose-700" />
            Unable to copy
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Copy Reply
          </>
        )}
      </button>

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus-visible:outline-offset-2 sm:justify-start"
      >
        <MessageCircle className="h-3.5 w-3.5" />
        Send via WhatsApp
      </a>
    </div>
  );
}
